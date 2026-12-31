import React, { useState } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { GET as receipt } from "@/app/api/orders/route";
import { SuccessView } from "@/app/success/success-view";
import { buildOrderConfirmationEmail } from "@/lib/email";
import { findJobByCheckoutSession } from "@/lib/jobs";
import { hasPaymentHold } from "@/lib/payment-hold";
import type { PreviewJob } from "@/lib/types";

vi.mock("@/lib/jobs", async (original) => ({
  ...await original<typeof import("@/lib/jobs")>(),
  findJobByCheckoutSession: vi.fn(),
}));
vi.mock("@/lib/payment-hold", () => ({ hasPaymentHold: vi.fn() }));
vi.mock("react", async (original) => {
  const react = await original<typeof import("react")>();
  return { ...react, useState: vi.fn(react.useState) };
});

const sessionId = "cs_test_primary";
const request = (id = sessionId) =>
  new Request("https://example.test/api/orders?session_id=" + encodeURIComponent(id));
const selection = { frame: "black", pack: "single", digitalBump: false } as const;
const paidAt = "2026-12-24T12:00:00.000Z";
function paidJob(amountCents: number, mode: "stripe" | "mock" = "stripe"): PreviewJob {
  const id = mode === "mock" ? "mock_cs_primary" : sessionId;
  return {
    id: "ab".repeat(16), sessionId: "visitor", styleId: "gallery", status: "ready",
    createdAt: paidAt, updatedAt: paidAt, deleteAfter: paidAt, paidAt,
    uploads: [], fulfillmentStatus: "ordered",
    checkout: { mode, sessionId: id, url: "private", eventId: "event", selection, amountCents },
    paidSessions: [
      { sessionId: "cs_test_secondary", selection, amountCents: 16400, paidAt, needsReview: true },
      { sessionId: id, selection, amountCents, paidAt },
    ],
  };
}

function renderReceipt(payload: unknown, id = sessionId) {
  // Supply the API result to the first render without polling a server.
  vi.mocked(useState).mockReturnValueOnce([payload, vi.fn()]);
  return renderToStaticMarkup(React.createElement(SuccessView, { sessionId: id }));
}

beforeEach(() => {
  vi.stubGlobal("React", React);
  vi.mocked(hasPaymentHold).mockResolvedValue(false);
  vi.mocked(findJobByCheckoutSession).mockResolvedValue(null);
});
afterEach(() => {
  vi.clearAllMocks();
  vi.unstubAllGlobals();
});

describe("order total at payment", () => {
  it.each([
    ["a previous catalog price", 8900, "$89"],
    ["shipping and tax", 11487, "$114.87"],
  ] as const)("uses the same saved total for %s on the receipt and both email formats", async (_, cents, total) => {
    const job = paidJob(cents);
    vi.mocked(findJobByCheckoutSession).mockResolvedValue(job);
    const response = await receipt(request());
    const payload = await response.json();
    expect(response.headers.get("cache-control")).toContain("no-store");
    expect(payload.paidTotalCents).toBe(cents);
    expect(payload).not.toHaveProperty("testTotalCents");
    expect(hasPaymentHold).toHaveBeenCalledWith(sessionId);
    const email = buildOrderConfirmationEmail(job);
    for (const rendered of [renderReceipt(payload), email.text, email.html]) {
      expect(rendered).toContain(total);
      expect(rendered).not.toContain("$99");
      expect(rendered).not.toContain("$164");
    }
  });

  it("uses the matching paid session even when the checkout carries an older quote", async () => {
    const job = paidJob(11487);
    job.checkout!.amountCents = 9900;
    vi.mocked(findJobByCheckoutSession).mockResolvedValue(job);
    expect((await (await receipt(request())).json()).paidTotalCents).toBe(11487);
    expect(buildOrderConfirmationEmail(job).text).toContain("Total: $114.87");
  });

  it("shows gross including tax and shipping for a two-pack with a file", async () => {
    const job = paidJob(18507);
    const amounts = { subtotalCents: 16400, physicalCents: 14900, taxCents: 1312, shippingCents: 795 };
    const bundle = { ...selection, pack: "two_pack", digitalBump: true } as const;
    job.checkout = { ...job.checkout!, amounts, selection: bundle };
    job.paidSessions![1] = { ...job.paidSessions![1], amounts, selection: bundle };
    vi.mocked(findJobByCheckoutSession).mockResolvedValue(job);
    const payload = await (await receipt(request())).json();
    expect(payload.paidTotalCents).toBe(18507);
    expect(payload).not.toHaveProperty("paidSessions");
    const email = buildOrderConfirmationEmail(job);
    for (const rendered of [renderReceipt(payload), email.text, email.html]) {
      expect(rendered).toContain("$185.07");
      expect(rendered).not.toContain("$164");
    }
  });

  it("never exposes the primary total to a second payment under review", async () => {
    const job = paidJob(11487);
    vi.mocked(findJobByCheckoutSession).mockResolvedValue(job);
    const payload = await (await receipt(request("cs_test_secondary"))).json();
    expect(payload.needsReview).toBe(true);
    expect(payload).not.toHaveProperty("paidTotalCents");
    expect(payload).not.toHaveProperty("testTotalCents");
    expect(hasPaymentHold).toHaveBeenCalledWith("cs_test_secondary");
  });

  it("falls back to the paid checkout for older orders without a session ledger", async () => {
    const job = paidJob(8950);
    delete job.paidSessions;
    vi.mocked(findJobByCheckoutSession).mockResolvedValue(job);
    expect((await (await receipt(request())).json()).paidTotalCents).toBe(8950);
    expect(buildOrderConfirmationEmail(job).text).toContain("Total: $89.50");
  });

  it("keeps the separate test total on mock receipts", async () => {
    const job = paidJob(11200, "mock");
    vi.mocked(findJobByCheckoutSession).mockResolvedValue(job);
    const payload = await (await receipt(request(job.checkout!.sessionId))).json();
    expect(payload.testTotalCents).toBe(11200);
    expect(payload).not.toHaveProperty("paidTotalCents");
    expect(renderReceipt(payload, job.checkout!.sessionId)).toContain("$112");
    expect(hasPaymentHold).not.toHaveBeenCalled();
  });

  it("never substitutes today's price when the paid total is missing", async () => {
    const job = paidJob(NaN);
    vi.mocked(findJobByCheckoutSession).mockResolvedValue(job);
    const payload = await (await receipt(request())).json();
    expect(payload).not.toHaveProperty("paidTotalCents");
    expect(renderReceipt(payload)).not.toContain("$99");
    expect(buildOrderConfirmationEmail(job).text).toContain("Total: —");
  });
});

describe("unresolved payments", () => {
  it.each(["missing", "unpaid", "paid"])("reveals only the review status for a held session with %s job", async (state) => {
    const job = paidJob(11487);
    if (state !== "paid") delete job.paidAt;
    vi.mocked(findJobByCheckoutSession).mockResolvedValue(state === "missing" ? null : job);
    vi.mocked(hasPaymentHold).mockResolvedValue(true);
    const response = await receipt(request());
    expect(hasPaymentHold).toHaveBeenCalledWith(sessionId);
    expect(response.status).toBe(200);
    expect(response.headers.get("cache-control")).toContain("no-store");
    const payload = await response.json();
    expect(payload).toEqual({ paid: true, needsReview: true, canCancel: false });
    expect(renderReceipt(payload)).toContain("Payment under review");
  });

  it.each(["", "mock_cs_other", "cs_", "cs_../bad", "cs_" + "a".repeat(198)])(
    "skips hold lookup for invalid or non-Stripe session %s", async (id) => {
      vi.mocked(hasPaymentHold).mockResolvedValue(true);
      expect((await receipt(request(id))).status).toBe(404);
      expect(hasPaymentHold).not.toHaveBeenCalled();
    },
  );

  it("keeps unknown and pending receipts separate without a recorded hold", async () => {
    expect((await receipt(request())).status).toBe(404);
    const job = paidJob(11487);
    delete job.paidAt;
    delete job.paidSessions;
    vi.mocked(findJobByCheckoutSession).mockResolvedValue(job);
    expect(await (await receipt(request())).json()).toEqual({ paid: false, needsReview: false, canCancel: false });
  });
});
