import { mkdtemp, rm } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import sharp from "sharp";
import type Stripe from "stripe";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { buildArteloCreateOrder } from "@/lib/artelo";
import { fulfillPaidPreview } from "@/lib/fulfillment";
import { findJobByCheckoutSession, readJob, toPublicPreview, writeJob } from "@/lib/jobs";
import { processPreview, startPreview } from "@/lib/previews";
import { MemoryRateLimitStore, setRateLimitStoreForTests } from "@/lib/rate-limit";
import { createCheckoutForPreview, onCheckoutCompleted } from "@/lib/stripe-checkout";
import { readDataFile } from "@/lib/storage";
import type { ShippingAddress } from "@/lib/types";

let dir = "";
beforeEach(async () => {
  dir = await mkdtemp(path.join(os.tmpdir(), "audit-"));
  vi.stubEnv("DATA_DIR", dir);
  for (const k of ["GEMINI_API_KEY", "ARTELO_API_KEY", "TOPAZ_API_KEY", "TURNSTILE_SECRET_KEY", "STRIPE_SECRET_KEY"]) {
    vi.stubEnv(k, "");
  }
  setRateLimitStoreForTests(new MemoryRateLimitStore());
});
afterEach(async () => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  setRateLimitStoreForTests(null);
  await rm(dir, { recursive: true, force: true });
});

async function photo() {
  return sharp({ create: { width: 900, height: 1200, channels: 3, background: "#884422" } })
    .withExif({ IFD0: { Copyright: "x" }, IFD3: { GPSLatitudeRef: "N", GPSLatitude: "59/1 19/1 0/1" } })
    .jpeg()
    .toBuffer();
}
async function ready(session = "s1") {
  const p = await startPreview({ sessionId: session, ip: "1.1.1.1", styleId: "gallery", files: [{ bytes: await photo() }] });
  await processPreview(p.id);
  return p.id;
}
async function withStripe(id: string, sessionId: string) {
  const job = (await readJob(id))!;
  job.checkout = {
    mode: "stripe",
    sessionId,
    url: "https://x",
    eventId: "e",
    selection: { frame: "black", pack: "single", digitalBump: false },
    amountCents: 9900,
    tracking: { fbp: "fb.1.1.2", fbc: "fb.1.1.click", ip: "1.1.1.1", userAgent: "UA" },
  } as never;
  await writeJob(job);
}
const paid = (id: string, sessionId: string, email = "a@b.co") =>
  ({
    id: sessionId,
    payment_status: "paid",
    amount_total: 9900,
    currency: "usd",
    metadata: { preview_id: id, frame: "black", pack: "single", digital_bump: "false" },
    customer_details: { email, name: "Jane Doe" },
    collected_information: {
      shipping_details: { name: "Jane Doe", address: { line1: "100 Main St", city: "Miami", state: "FL", postal_code: "33101", country: "US" } },
    },
  }) as unknown as Stripe.Checkout.Session;

const shipping: ShippingAddress = {
  name: "Jane Doe",
  email: "a@b.co",
  street1: "100 Main St",
  city: "Miami",
  state: "FL",
  zipcode: "33101",
  country: "US",
};

describe("PR #3 fixes, proven against the previously failing repro", () => {
  it("A: the stored upload no longer keeps EXIF/GPS", async () => {
    const id = await ready();
    const job = (await readJob(id))!;
    const meta = await sharp(await readDataFile(job.uploads[0]!.relativePath)).metadata();
    expect(meta.exif).toBeUndefined();
  });

  it("B: a live Stripe payment with missing provider keys is blocked, never silently mocked", async () => {
    vi.stubEnv("STRIPE_SECRET_KEY", "sk_live_example");
    const id = await ready();
    await withStripe(id, "cs_live_1");
    const r = await onCheckoutCompleted(paid(id, "cs_live_1"));
    const job = (await readJob(id))!;
    expect(r.ok).toBe(false);
    expect(job.fulfillmentStatus).not.toBe("ordered");
    expect(job.artelo).toBeUndefined();
  });

  it("C: a paid older tab is still recorded and fulfilled, never dropped", async () => {
    const id = await ready();
    await withStripe(id, "cs_NEW");
    const r = await onCheckoutCompleted(paid(id, "cs_OLD"));
    expect(r.ok).toBe(true);
    expect((await readJob(id))!.paidAt).toBeDefined();
  });

  it("D: Meta Purchase carries fbp/fbc/ip/user agent and a failed send is never marked sent", async () => {
    vi.stubEnv("META_PIXEL_ID", "1");
    vi.stubEnv("META_CAPI_ACCESS_TOKEN", "t");
    vi.stubEnv("META_CAPI_ENABLED", "true");
    const bodies: string[] = [];
    vi.stubGlobal(
      "fetch",
      vi.fn(async (_u: string, i: RequestInit) => {
        bodies.push(String(i.body));
        return new Response("{}", { status: 500 });
      }),
    );
    const id = await ready();
    await withStripe(id, "cs_1");
    await onCheckoutCompleted(paid(id, "cs_1"));
    const ev = JSON.parse(bodies.find((b) => b.includes("Purchase"))!).data[0];
    const job = (await readJob(id))!;
    expect(Object.keys(ev.user_data).sort()).toEqual(
      ["client_ip_address", "client_user_agent", "em", "external_id", "fbc", "fbp"].sort(),
    );
    expect(ev.user_data.fbp).toBe("fb.1.1.2");
    expect(ev.user_data.fbc).toBe("fb.1.1.click");
    expect(job.orderTracking?.meta?.status).toBe("failed");
    expect(job.orderTracking?.meta?.sentAt).toBeUndefined();
  });

  it("E: a failed AI generation returns the free preview instead of locking the visitor out", async () => {
    vi.stubEnv("GEMINI_API_KEY", "k");
    // A non-retryable 401 fails fast; 5xx would trigger the SDK's own backoff retries.
    vi.stubGlobal("fetch", vi.fn(async () => new Response("x", { status: 401 })));
    for (let i = 0; i < 2; i += 1) {
      const id = await ready("same");
      expect((await readJob(id))!.status).toBe("failed");
    }
    const third = await ready("same");
    expect((await readJob(third))!.status).toBe("failed");
    expect((await readJob(third))!.previewNum).toBe(1);
  });

  it("F: an email over 50 characters is omitted from the Artelo order", () => {
    const shipping = {
      name: "Jane Doe",
      email: `${"a".repeat(45)}@example.com`,
      street1: "100 Main St",
      city: "Miami",
      state: "FL",
      zipcode: "33101",
      country: "US" as const,
    };
    const body = buildArteloCreateOrder({
      orderId: "plabc",
      createdAt: "2026-12-22T00:00:00.000Z",
      shipping,
      artworkUrl: "https://x.co/a.jpg",
      isTestOrder: true,
      selection: { frame: "black", pack: "single", digitalBump: false },
    });
    expect(body.customerAddress).not.toHaveProperty("email");
    const ok = buildArteloCreateOrder({
      orderId: "plabc",
      createdAt: "2026-12-22T00:00:00.000Z",
      shipping: { ...shipping, email: "a@b.co" },
      artworkUrl: "https://x.co/a.jpg",
      isTestOrder: true,
      selection: { frame: "black", pack: "single", digitalBump: false },
    });
    expect(ok.customerAddress.email).toBe("a@b.co");
  });

  it("C2: a paid older tab records its own selection even when a newer tab changed it", async () => {
    const id = await ready();
    // Tab 2 opened $114 (single + digital), then Tab 1 ($99) completes.
    const job = (await readJob(id))!;
    job.checkout = {
      mode: "stripe",
      sessionId: "cs_NEW",
      url: "https://x",
      eventId: "e2",
      selection: { frame: "black", pack: "single", digitalBump: true },
      amountCents: 11400,
    } as never;
    await writeJob(job);
    const r = await onCheckoutCompleted(paid(id, "cs_OLD"));
    expect(r.ok).toBe(true);
    const after = (await readJob(id))!;
    expect(after.checkout!.selection).toEqual({ frame: "black", pack: "single", digitalBump: false, digitalOnly: false });
    expect(after.checkout!.sessionId).toBe("cs_OLD");
    expect(await findJobByCheckoutSession("cs_OLD")).not.toBeNull();
  });

  it("C3: a second different paid session is stored as needs_review, never printed twice", async () => {
    const id = await ready();
    await withStripe(id, "cs_1");
    expect((await onCheckoutCompleted(paid(id, "cs_1"))).ok).toBe(true);
    const paid2 = {
      ...paid(id, "cs_2"),
      amount_total: 11400,
      metadata: { preview_id: id, frame: "black", pack: "single", digital_bump: "true" },
    } as unknown as Stripe.Checkout.Session;
    expect((await onCheckoutCompleted(paid2)).ok).toBe(true);
    const job = (await readJob(id))!;
    expect(job.needsReview).toBe(true);
    expect(job.paidSessions).toHaveLength(2);
  });

  it("G: a duplicate webhook on an ordered job keeps fulfillmentStatus ordered", async () => {
    const id = await ready();
    await withStripe(id, "cs_1");
    expect((await onCheckoutCompleted(paid(id, "cs_1"))).ok).toBe(true);
    const r2 = await onCheckoutCompleted(paid(id, "cs_1"));
    expect(r2.ok && r2.duplicate).toBe(true);
    expect((await readJob(id))!.fulfillmentStatus).toBe("ordered");
  });

  it("G2: a Meta-only retry never re-sends PostHog", async () => {
    vi.stubEnv("POSTHOG_API_KEY", "phc_test");
    vi.stubEnv("META_PIXEL_ID", "1");
    vi.stubEnv("META_CAPI_ACCESS_TOKEN", "t");
    vi.stubEnv("META_CAPI_ENABLED", "true");
    const posthogCalls: string[] = [];
    const metaCalls: string[] = [];
    vi.stubGlobal(
      "fetch",
      vi.fn(async (u: string) => {
        const url = String(u);
        if (url.includes("posthog")) posthogCalls.push(url);
        if (url.includes("graph.facebook")) metaCalls.push(url);
        return new Response("{}", { status: url.includes("graph.facebook") ? 500 : 200 });
      }),
    );
    const id = await ready();
    await withStripe(id, "cs_1");
    await onCheckoutCompleted(paid(id, "cs_1"));
    expect(posthogCalls).toHaveLength(1);
    expect(metaCalls).toHaveLength(1);
    await onCheckoutCompleted(paid(id, "cs_1"));
    expect(posthogCalls).toHaveLength(1); // PostHog not duplicated
    expect(metaCalls).toHaveLength(2); // Meta retried
  });

  it("G3: a cs_test_ order skips Meta CAPI without a test event code", async () => {
    vi.stubEnv("POSTHOG_API_KEY", "phc_test");
    vi.stubEnv("META_PIXEL_ID", "1");
    vi.stubEnv("META_CAPI_ACCESS_TOKEN", "t");
    const metaCalls: string[] = [];
    vi.stubGlobal(
      "fetch",
      vi.fn(async (u: string) => {
        if (String(u).includes("graph.facebook")) metaCalls.push(String(u));
        return new Response("{}", { status: 200 });
      }),
    );
    const id = await ready();
    await withStripe(id, "cs_test_123");
    await onCheckoutCompleted(paid(id, "cs_test_123"));
    expect(metaCalls).toHaveLength(0);
    expect((await readJob(id))!.orderTracking?.meta?.status).toBe("skipped");
  });

  it("H: checkout for an already-paid preview is rejected without clobbering the order", async () => {
    const id = await ready();
    await withStripe(id, "cs_1");
    expect((await onCheckoutCompleted(paid(id, "cs_1"))).ok).toBe(true);
    await expect(
      createCheckoutForPreview({ previewId: id, origin: "http://localhost:3000", selection: { frame: "black", pack: "single", digitalBump: false } }),
    ).rejects.toMatchObject({ status: 409 });
    const job = (await readJob(id))!;
    expect(job.paidAt).toBeDefined();
    expect(job.paidSessions).toHaveLength(1);
    expect(job.artelo).toBeDefined();
  });

  it("I: a second paid session records its own paidAt and exposes needsReview", async () => {
    const id = await ready();
    await withStripe(id, "cs_1");
    const t1 = "2026-12-22T10:00:00.000Z";
    expect(
      (await fulfillPaidPreview({ previewId: id, stripeSessionId: "cs_1", shipping, checkoutMode: "stripe", paidAt: t1, selection: { frame: "black", pack: "single", digitalBump: false }, amountCents: 9900 })).ok,
    ).toBe(true);
    const t2 = "2026-12-22T11:00:00.000Z";
    expect(
      (await fulfillPaidPreview({ previewId: id, stripeSessionId: "cs_2", shipping, checkoutMode: "stripe", paidAt: t2, selection: { frame: "black", pack: "single", digitalBump: true }, amountCents: 11400 })).ok,
    ).toBe(true);
    const job = (await readJob(id))!;
    expect(job.paidSessions).toHaveLength(2);
    expect(job.paidSessions![1]!.paidAt).toBe(t2);
    expect(job.paidSessions![1]!.selection.digitalBump).toBe(true);
    const pub = toPublicPreview(job, "cs_2");
    expect(pub.needsReview).toBe(true);
    expect(pub.orderSelection?.digitalBump).toBe(true);
    expect(pub.digitalFileReady).toBe(true);
  });

  it("J: no_payment_required is rejected", async () => {
    const id = await ready();
    await withStripe(id, "cs_1");
    const noPay = { ...paid(id, "cs_1"), payment_status: "no_payment_required" } as unknown as Stripe.Checkout.Session;
    const r = await onCheckoutCompleted(noPay);
    expect(r).toMatchObject({ ok: false, retry: false });
  });

  it("K: a $0 order skips Meta CAPI without a test event code", async () => {
    vi.stubEnv("POSTHOG_API_KEY", "phc_test");
    vi.stubEnv("META_PIXEL_ID", "1");
    vi.stubEnv("META_CAPI_ACCESS_TOKEN", "t");
    const metaCalls: string[] = [];
    vi.stubGlobal(
      "fetch",
      vi.fn(async (u: string) => {
        if (String(u).includes("graph.facebook")) metaCalls.push(String(u));
        return new Response("{}", { status: 200 });
      }),
    );
    const id = await ready();
    await withStripe(id, "cs_1");
    const job = (await readJob(id))!;
    job.checkout!.amountCents = 0;
    await writeJob(job);
    await fulfillPaidPreview({ previewId: id, stripeSessionId: "cs_1", shipping, checkoutMode: "stripe", selection: { frame: "black", pack: "single", digitalBump: false }, amountCents: 0 });
    expect(metaCalls).toHaveLength(0);
    expect((await readJob(id))!.orderTracking?.meta?.status).toBe("skipped");
  });
});
