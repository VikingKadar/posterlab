import { mkdtemp, rm } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import sharp from "sharp";
import type Stripe from "stripe";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { readJob, writeJob } from "@/lib/jobs";
import { processPreview, startPreview } from "@/lib/previews";
import { MemoryRateLimitStore, setRateLimitStoreForTests } from "@/lib/rate-limit";
import { onCheckoutCompleted } from "@/lib/stripe-checkout";
import { readDataFile } from "@/lib/storage";

let dir = "";
beforeEach(async () => {
  dir = await mkdtemp(path.join(os.tmpdir(), "audit-"));
  vi.stubEnv("DATA_DIR", dir);
  for (const k of ["GEMINI_API_KEY","ARTELO_API_KEY","TOPAZ_API_KEY","TURNSTILE_SECRET_KEY"]) vi.stubEnv(k, "");
  setRateLimitStoreForTests(new MemoryRateLimitStore());
});
afterEach(async () => { vi.unstubAllEnvs(); vi.unstubAllGlobals(); setRateLimitStoreForTests(null); await rm(dir, { recursive: true, force: true }); });

async function photo() {
  return sharp({ create: { width: 900, height: 1200, channels: 3, background: "#884422" } })
    .withExif({ IFD0: { Copyright: "x" }, IFD3: { GPSLatitudeRef: "N", GPSLatitude: "59/1 19/1 0/1" } }).jpeg().toBuffer();
}
async function ready(session = "s1") {
  const p = await startPreview({ sessionId: session, ip: "1.1.1.1", styleId: "gallery", files: [{ bytes: await photo() }] });
  await processPreview(p.id);
  return p.id;
}
async function withStripe(id: string, sessionId: string) {
  const job = (await readJob(id))!;
  job.checkout = { mode: "stripe", sessionId, url: "https://x", eventId: "e", selection: { frame: "black", pack: "single", digitalBump: false }, amountCents: 9900 } as never;
  await writeJob(job);
}
const paid = (id: string, sessionId: string, email = "a@b.co") => ({
  id: sessionId, payment_status: "paid", amount_total: 9900, currency: "usd",
  metadata: { preview_id: id, frame: "black", pack: "single", digital_bump: "false" },
  customer_details: { email, name: "Jane Doe" },
  collected_information: { shipping_details: { name: "Jane Doe", address: { line1: "100 Main St", city: "Miami", state: "FL", postal_code: "33101", country: "US" } } },
}) as unknown as Stripe.Checkout.Session;

describe("AUDIT repro against PR #3 @ 9ea47c5", () => {
  it("A: uploaded photo keeps its EXIF/GPS block", async () => {
    const id = await ready(); const job = (await readJob(id))!;
    const meta = await sharp(await readDataFile(job.uploads[0]!.relativePath)).metadata();
    console.log("A exif bytes stored:", meta.exif?.length ?? 0);
    expect(meta.exif).toBeTruthy();
  });
  it("B: paid order with no Artelo/Topaz keys is reported as 'ordered' but nothing is printed", async () => {
    const id = await ready(); await withStripe(id, "cs_live_1");
    const r = await onCheckoutCompleted(paid(id, "cs_live_1")); const job = (await readJob(id))!;
    console.log("B:", r.ok, job.fulfillmentStatus, job.artelo?.mode, job.printMeta?.upscaleProvider);
    expect([r.ok, job.fulfillmentStatus, job.artelo?.mode, job.printMeta?.upscaleProvider]).toEqual([true, "ordered", "mock", "local"]);
  });
  it("C: customer who pays the first tab after changing the order is charged but never fulfilled", async () => {
    const id = await ready(); await withStripe(id, "cs_NEW");
    const r = await onCheckoutCompleted(paid(id, "cs_OLD")); console.log("C:", JSON.stringify(r));
    expect(r).toMatchObject({ ok: false, retry: false }); expect((await readJob(id))!.paidAt).toBeUndefined();
  });
  it("D: Purchase to Meta has no fbp/fbc/ip/user agent; a failed send is marked as sent", async () => {
    vi.stubEnv("META_PIXEL_ID", "1"); vi.stubEnv("META_CAPI_ACCESS_TOKEN", "t");
    const bodies: string[] = [];
    vi.stubGlobal("fetch", vi.fn(async (_u: string, i: RequestInit) => { bodies.push(String(i.body)); return new Response("{}", { status: 500 }); }));
    const id = await ready(); await withStripe(id, "cs_1"); await onCheckoutCompleted(paid(id, "cs_1"));
    const ev = JSON.parse(bodies.find((b) => b.includes("Purchase"))!).data[0]; const job = (await readJob(id))!;
    console.log("D user_data keys:", Object.keys(ev.user_data), "url:", ev.event_source_url, "sentAt after HTTP 500:", Boolean(job.orderTracking?.sentAt));
    expect(Object.keys(ev.user_data).sort()).toEqual(["em", "external_id"]); expect(job.orderTracking?.sentAt).toBeTruthy();
  });
  it("E: a failed AI generation still consumes the free quota", async () => {
    vi.stubEnv("GEMINI_API_KEY", "k"); vi.stubGlobal("fetch", vi.fn(async () => new Response("x", { status: 503 })));
    for (let i = 0; i < 2; i++) { const id = await ready("same"); expect((await readJob(id))!.status).toBe("failed"); }
    await expect(ready("same")).rejects.toThrow(/both free previews/);
    console.log("E: 2 failures, 0 previews shown, customer is locked out");
  });
  it("F: 51+ char email is accepted although Artelo's schema caps email at 50", async () => {
    const id = await ready(); await withStripe(id, "cs_2");
    const r = await onCheckoutCompleted(paid(id, "cs_2", "a".repeat(45) + "@example.com")); expect(r.ok).toBe(true);
  });
});
