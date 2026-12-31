import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type Stripe from "stripe";
import { GET as receipt } from "@/app/api/orders/route";
import { RedisJobStore, setJobStoreForTests } from "@/lib/job-store";
import { readJob, writeJob } from "@/lib/jobs";
import { assessPaidCheckout } from "@/lib/paid-checkout";
import { applyVerifiedPayment } from "@/lib/payment-record";
import { persistPaidSessionForDurableQueue } from "@/lib/stripe-checkout";
import type { PreviewJob } from "@/lib/types";
import { createFulfillmentRunners } from "@/server/fulfillment-runners";
import { MemoryRedisLike } from "./support/memory-redis";

vi.mock("@/lib/signed-url", () => ({ signedPrintUrl: () => "https://example.test/print" }));

const previewId = "ab".repeat(16);
const paidAt = "2026-01-02T00:00:00.000Z";
const a = "cs_test_A";
const b = "cs_test_B";
const selection = { frame: "black", pack: "single", digitalBump: false } as const;
const shipping = {
  name: "Test", email: "test@example.com", street1: "100 Test", city: "Miami", state: "FL",
  zipcode: "33101", country: "US" as const,
};
const split = (subtotalCents: number, taxCents = 0, shippingCents = 0) =>
  ({ subtotalCents, physicalCents: subtotalCents, taxCents, shippingCents });
const payment = (sessionId: string, subtotal = 9900, tax = 0) => ({
  sessionId, paidAt, selection, shipping, amountCents: subtotal + tax, amounts: split(subtotal, tax),
  paymentIntentId: "pi_" + sessionId, mode: "stripe" as const,
});
function openQuote(sessionId = a, amountCents = 9900): PreviewJob {
  const file = { relativePath: "test", bytes: 1, mimeType: "image/jpeg" };
  return {
    id: previewId, status: "ready", fulfillmentStatus: "idle", createdAt: paidAt, updatedAt: paidAt,
    sessionId: "visitor", styleId: "gallery", uploads: [], deleteAfter: paidAt, preview: file, originalPreview: file,
    checkout: { mode: "stripe", sessionId, selection, amountCents, url: "private", eventId: "evt", privacyRef: "private" },
  };
}
function session(sessionId: string, subtotal: number, tax = 0) {
  return {
    id: sessionId, payment_status: "paid", payment_intent: "pi_" + sessionId,
    amount_subtotal: subtotal, amount_total: subtotal + tax, currency: "usd",
    total_details: { amount_discount: 0, amount_tax: tax, amount_shipping: 0 },
    metadata: { preview_id: previewId, frame: "black", pack: "single", digital_bump: "false",
      order_total_cents: String(subtotal) },
    customer_details: { name: shipping.name, email: shipping.email },
    collected_information: { shipping_details: { name: shipping.name, address: {
      line1: shipping.street1, city: shipping.city, state: shipping.state, postal_code: shipping.zipcode, country: "US",
    } } },
  } as unknown as Stripe.Checkout.Session;
}

beforeEach(() => {
  setJobStoreForTests(new RedisJobStore(new MemoryRedisLike()));
  vi.stubGlobal("fetch", vi.fn(async () => { throw new Error("NETWORK_DISABLED"); }));
  vi.stubEnv("ARTELO_API_KEY", "");
});
afterEach(() => {
  setJobStoreForTests(null);
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

describe("reconciliation under the preview lock", () => {
  it("accepts only one total when two assessments finish before either is persisted", async () => {
    await writeJob(openQuote());
    const checked = await Promise.all([0, 792].map(tax => assessPaidCheckout(session(a, 9900, tax))));
    const results = await Promise.all(checked.map((item) => {
      if (!item.ok) throw new Error("both assessments should initially pass");
      return persistPaidSessionForDurableQueue({ ...item, sessionId: a, paidAt });
    }));
    expect(results.filter(result => result.enqueue)).toHaveLength(1);
    expect(results).toContainEqual({ ok: false, enqueue: false, error: "RECEIPT_CONFLICT" });
    const saved = await readJob(previewId);
    expect(saved!.paidSessions).toHaveLength(1);
    expect(saved!.checkout!.amountCents).toBe(results[0].enqueue ? 9900 : 10692);
  });

  for (const id of [a, b]) {
    it.each([
      ["gross", { amountCents: 9900, amounts: split(9900) }],
      ["tax allocation", { amounts: split(9900, 0, 792) }],
      ["physical price", { amounts: { ...split(9900, 792), physicalCents: 9400 } }],
      ["selection", { selection: { ...selection, frame: "oak" } }],
      ["intent", { paymentIntentId: "pi_other" }],
    ] as const)("rejects an inconsistent %s for " + id + " without mutating either receipt", (_, fields) => {
      const job = openQuote();
      expect(applyVerifiedPayment(job, payment(a, 9900, 792))).toBe("first");
      expect(applyVerifiedPayment(job, payment(b, 9900, 792))).toBe("stop");
      const before = structuredClone(job);
      expect(applyVerifiedPayment(job, { ...payment(id, 9900, 792), ...fields })).toBe("conflict");
      expect(job).toStrictEqual(before);
    });
  }

  it("checks the primary checkout even when the saved session matches the retry", () => {
    const job = openQuote();
    applyVerifiedPayment(job, payment(a));
    job.checkout!.amountCents = 9400;
    delete job.paidSessions![0].paymentIntentId;
    const before = structuredClone(job);
    expect(applyVerifiedPayment(job, payment(a))).toBe("conflict");
    expect(job).toStrictEqual(before);
  });

  it("stops a retry with a missing intent when the two saved references disagree", () => {
    const job = openQuote();
    applyVerifiedPayment(job, payment(a));
    job.paymentIntentId = "pi_other";
    const before = structuredClone(job);
    expect(applyVerifiedPayment(job, { ...payment(a), paymentIntentId: null })).toBe("conflict");
    expect(job).toStrictEqual(before);
  });

  it("checks a superseded quote against merchandise before accepting a new charge", () => {
    const job = openQuote(b);
    job.previousQuotes = [{ sessionId: a, selection, amountCents: 9400 }];
    const before = structuredClone(job);
    expect(applyVerifiedPayment(job, payment(a))).toBe("conflict");
    expect(job).toStrictEqual(before);
    expect(applyVerifiedPayment(job, payment(a, 9400, 500))).toBe("first");
    expect(job.checkout?.amountCents).toBe(9900);
  });

  it("fills only missing secondary fields on a matching retry", () => {
    const job = openQuote();
    applyVerifiedPayment(job, payment(a));
    applyVerifiedPayment(job, { ...payment(b), amounts: undefined, paymentIntentId: null });
    expect(applyVerifiedPayment(job, payment(b))).toBe("stop");
    expect(job.paidSessions![1]).toMatchObject({ amounts: split(9900), paymentIntentId: "pi_" + b, needsReview: true });
    expect(job.paymentIntentId).toBe("pi_" + a);
  });

  it("preserves the displaced quote when an older tab pays first after a price change", async () => {
    const job = openQuote(b, 9400);
    job.previousQuotes = [{ sessionId: a, selection, amountCents: 9400 }];
    await writeJob(job);
    for (const id of [a, b]) {
      const checked = await assessPaidCheckout(session(id, 9400));
      if (!checked.ok) throw new Error(checked.error);
      expect(await persistPaidSessionForDurableQueue({ ...checked, sessionId: id, paidAt }))
        .toMatchObject({ ok: true, enqueue: id === a });
    }
    const saved = await readJob(previewId);
    expect(saved!.previousQuotes).toEqual([{ sessionId: b, selection, amountCents: 9400 }]);
    expect(saved!.paidSessions).toMatchObject([
      { sessionId: a, amountCents: 9400 }, { sessionId: b, amountCents: 9400, needsReview: true },
    ]);
  });

  it.each([true, false])("restores a verified $94 split without repricing (legacy ledger present %s)", async (ledger) => {
    const job = openQuote(a, 9400);
    job.paidAt = paidAt;
    job.shipping = shipping;
    job.print = job.originalPreview;
    if (ledger) job.paidSessions = [{ sessionId: a, selection, amountCents: 9400, paidAt }];
    await writeJob(job);
    const checked = await assessPaidCheckout(session(a, 9400));
    if (!checked.ok) throw new Error(checked.error);
    const result = await persistPaidSessionForDurableQueue({ ...checked, sessionId: a, paidAt: "2026-01-03T00:00:00Z" });
    expect(result).toMatchObject({ ok: true, enqueue: true, paidAt, paymentIntentId: "pi_" + a });
    const saved = await readJob(previewId);
    expect(saved!.checkout!.amounts).toEqual(split(9400));
    expect(saved!.paidSessions).toMatchObject([{ amounts: split(9400), paidAt, paymentIntentId: "pi_" + a }]);
    const response = await receipt(new Request("https://example.test/api/orders?session_id=" + a));
    expect(await response.json()).toMatchObject({ paidTotalCents: 9400, paid: true, needsReview: false });
    const print = vi.fn(async () => ({ mode: "mock" as const, id: "x", status: "test", isTestOrder: true, orderId: "pl-x" }));
    const runners = createFulfillmentRunners({ createArtelo: print });
    await runners.artelo({ orderId: "pl-x", checkoutSessionId: a, previewId, paidAtUnix: 1, steps: {} }, async () => {});
    expect(print).toHaveBeenCalledWith(expect.objectContaining({ total: 94, items: [expect.objectContaining({ unitPrice: 94 })] }));
  });
});
