import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { GET as status } from "@/app/api/previews/[id]/route";
import { GET as image } from "@/app/api/previews/[id]/image/route";
import { POST as retry } from "@/app/api/previews/[id]/retry/route";
import { POST as checkout } from "@/app/api/checkout/route";
import { POST as simulate } from "@/app/api/checkout/simulate/route";
import { GET as receipt } from "@/app/api/orders/route";
import PreviewPage from "@/app/preview/[id]/page";
import MockCheckoutPage from "@/app/checkout/mock/page";
import { testShipping } from "@/app/checkout/mock/test-shipping";
import { LocalFsJobStore, setJobStoreForTests } from "@/lib/job-store";
import { signRecoveryToken } from "@/lib/recovery-link";
import { LOCAL_STUDY } from "@/lib/providers/local-study";
import { SESSION_COOKIE } from "@/lib/session";
import { readDataFile } from "@/lib/storage";
import { retryPreview } from "@/lib/previews";
import { fulfillPaidPreview } from "@/lib/fulfillment";
import type { PreviewJob } from "@/lib/types";

const id = "ab".repeat(16);
const owner = "cd".repeat(16);
const origin = "https://shop.example";
let session: string | undefined;
let job: PreviewJob;
const context = { params: Promise.resolve({ id }) };
const request = (body: object = {}) => new Request(origin + "/api/checkout", {
  method: "POST", body: JSON.stringify({ previewId: id, ...body }),
});
const page = async (r?: string) => renderToStaticMarkup(await PreviewPage({
  ...context, searchParams: Promise.resolve({ r }),
}));
const mockPage = () => MockCheckoutPage({ searchParams: Promise.resolve({ preview: id }) });

vi.mock("next/headers", () => ({
  cookies: async () => ({ get: (key: string) => key === SESSION_COOKIE && session ? { value: session } : undefined }),
}));
vi.mock("next/server", async (original) => ({ ...await original<typeof import("next/server")>(), after: vi.fn() }));
vi.mock("@/lib/previews", () => ({ retryPreview: vi.fn(), processPreview: vi.fn() }));
vi.mock("@/lib/fulfillment", () => ({ fulfillPaidPreview: vi.fn(async () => ({ ok: true })) }));
vi.mock("@/lib/storage", async (original) => ({
  ...await original<typeof import("@/lib/storage")>(),
  readDataFile: vi.fn(async () => Buffer.from("watermarked")),
}));
vi.mock("@/app/preview/[id]/preview-view", () => ({
  PreviewView: ({ localPreview }: { localPreview: boolean }) => localPreview ? "Local portrait" : "Portrait",
}));

beforeEach(() => {
  vi.stubGlobal("React", React);
  vi.stubEnv("STRIPE_SECRET_KEY", "");
  vi.stubEnv("ORDER_EMAIL_ENABLED", "false");
  vi.stubEnv("ARTELO_ALLOW_LIVE_ORDERS", "false");
  vi.stubEnv("POSTERLAB_FLOWS", "0");
  vi.stubEnv("NEXT_PUBLIC_APP_URL", origin);
  session = owner;
  const now = new Date().toISOString();
  job = {
    id, sessionId: owner, createdAt: now, updatedAt: now, deleteAfter: new Date(Date.now() + 3_600_000).toISOString(),
    status: "ready", styleId: "royal", uploads: [], fulfillmentStatus: "idle", provider: "mock",
    preview: { relativePath: `previews/${id}.jpg`, mimeType: "image/jpeg", bytes: 11 },
    originalPreview: { relativePath: `originals/${id}.jpg`, mimeType: "image/jpeg", bytes: 20 },
  };
  const store = new LocalFsJobStore();
  vi.spyOn(store, "readJob").mockImplementation(async (key) => key === id ? structuredClone(job) : null);
  vi.spyOn(store, "listJobs").mockImplementation(async () => [job]);
  vi.spyOn(store, "writeJob").mockImplementation(async (next) => { job = next; });
  vi.spyOn(store, "findJobByCheckoutSession").mockImplementation(async (sid) => sid === job.checkout?.sessionId ? job : null);
  setJobStoreForTests(store);
});
afterEach(() => {
  vi.restoreAllMocks();
  vi.clearAllMocks();
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  setJobStoreForTests(null);
});

describe("private preview session", () => {
  it.each(["ORDER_EMAIL_ENABLED", "ARTELO_ALLOW_LIVE_ORDERS", "STRIPE_SECRET_KEY"])(
    "disables mock checkout and confirmation with %s configured", async (key) => {
      const { eventId } = await (await checkout(request())).json();
      vi.stubEnv(key, "true");
      await expect(mockPage()).rejects.toThrow(/404/);
      expect((await simulate(request({ version: eventId }))).status).toBe(403);
      expect(fulfillPaidPreview).not.toHaveBeenCalled();
    },
  );
  it.each([undefined, "ef".repeat(16), "invalid"])("denies missing or unrelated sessions (%s), even with a signed reminder", async (sid) => {
    session = sid;
    for (const response of [
      await status(request(), context), await image(request(), context), await retry(request(), context),
      await checkout(request({ sessionId: owner })), await simulate(request()),
    ]) {
      expect(response.status).toBe(404);
      expect(response.headers.get("Cache-Control")).toBe("private, no-store");
      expect(await response.json()).toEqual({ error: "Preview not found." });
    }
    expect(await page(signRecoveryToken(id))).toContain("same browser");
    expect(await page()).not.toContain("Local portrait");
    expect(readDataFile).not.toHaveBeenCalled();
    expect(retryPreview).not.toHaveBeenCalled();
    expect(fulfillPaidPreview).not.toHaveBeenCalled();
    expect(job.checkout).toBeUndefined();
  });

  it("allows same-browser access and retry, without exposing original bytes or the session cookie", async () => {
    expect(await page(signRecoveryToken(id))).toContain("Local portrait");
    expect(await page("invalid")).toContain("expired or is invalid");
    const state = await status(request(), context);
    expect(state.status).toBe(200);
    expect(await state.text()).not.toMatch(/originals|sessionId|cdcdcdcd/);
    const art = await image(request(), context);
    expect(art.headers.get("Cache-Control")).toBe("private, no-store");
    expect(await art.text()).toBe("watermarked");
    job.preview = job.originalPreview;
    expect((await image(request(), context)).status).toBe(404);
    expect(readDataFile).toHaveBeenCalledOnce();
    job.status = "failed";
    expect((await retry(request(), context)).status).toBe(200);
    expect(retryPreview).toHaveBeenCalledWith(id);
  });

  it("enforces the earlier of the recorded deadline or 72 hours and fails closed on malformed dates", async () => {
    job.createdAt = new Date(Date.now() - 72 * 3_600_000).toISOString();
    expect((await image(request(), context)).status).toBe(410);
    expect((await checkout(request())).status).toBe(410);
    expect((await retry(request(), context)).status).toBe(410);
    expect(await page()).not.toContain("Local portrait");
    job.createdAt = new Date().toISOString();
    job.deleteAfter = "invalid";
    expect((await status(request(), context)).status).toBe(410);
    job.deleteAfter = new Date().toISOString();
    expect((await status(request(), context)).status).toBe(410);
    session = undefined;
    expect((await status(request(), context)).status).toBe(404);
    expect(readDataFile).not.toHaveBeenCalled();
  });

  it("keeps local studies out of checkout when the local flow has been switched off", async () => {
    job.model = LOCAL_STUDY;
    vi.stubEnv("POSTERLAB_FLOWS", "0");
    expect((await image(request(), context)).status).toBe(404);
    expect((await checkout(request())).status).toBe(404);
    expect((await retry(request(), context)).status).toBe(404);
    expect(job.checkout).toBeUndefined();
  });

  it.each([false, true])("uses a synthetic recipient without collecting personal details in local mode, file only %s", async (digitalOnly) => {
    vi.stubEnv("POSTERLAB_FLOWS", "1");
    vi.stubEnv("POSTERLAB_STUDIO", "0");
    vi.stubEnv("VERCEL", undefined);
    vi.stubEnv("NEXT_PUBLIC_ALLOW_INDEXING", "false");
    vi.stubEnv("OPTIONAL_MEASUREMENT_ENABLED", "false");
    job.model = LOCAL_STUDY;
    const response = await checkout(request({ frame: "black", pack: "single", digitalBump: false, digitalOnly }));
    expect(response.status).toBe(200);
    const html = renderToStaticMarkup(await mockPage());
    expect(html).toContain("Place test order");
    expect(html).toContain(testShipping.email);
    expect(html.includes(testShipping.street1)).toBe(!digitalOnly);
    expect(html).not.toContain("<input");
    const { eventId } = await response.json();
    expect((await simulate(request({ version: eventId, shipping: { name: "Ignore this" } }))).status).toBe(200);
    expect(fulfillPaidPreview).toHaveBeenCalledWith(expect.objectContaining({ shipping: testShipping }));
  });

  it("keeps the mock checkout private and returns the paid receipt via its separate payment reference", async () => {
    const selection = { frame: "oak", pack: "two_pack", digitalBump: true };
    const response = await checkout(request(selection));
    expect(response.status).toBe(200);
    const { sessionId, eventId } = await response.json();
    expect(sessionId).not.toContain(id);
    expect(renderToStaticMarkup(await mockPage())).toContain("Recipient name");
    session = undefined;
    await expect(mockPage()).rejects.toThrow(/404/);
    expect((await simulate(request())).status).toBe(404);
    session = owner;
    const result = await simulate(request({ version: eventId, shipping: {
      name: "Test", email: "test@example.com", street1: "Test", city: "Test", state: "NY", zipcode: "01234",
    } }));
    expect(await result.json()).toEqual({ ok: true, redirect: "/success?session_id=" + sessionId });
    job.paidAt = new Date().toISOString();
    session = undefined;
    const order = await receipt(new Request(origin + "/api/orders?session_id=" + sessionId));
    expect(await order.json()).toMatchObject({ paid: true, checkoutSessionId: sessionId, testTotalCents: 16400 });
    expect((await image(request(), context)).status).toBe(404);
  });

  it("rejects stale test orders after a pack change, A-B-A or an equal-price frame change", async () => {
    const a = { frame: "black", pack: "single", digitalBump: false };
    const b = { frame: "oak", pack: "two_pack", digitalBump: true };
    const first = await (await checkout(request(a))).json();
    const shipping = { name: "Test", email: "test@example.com", street1: "Test", city: "Test", state: "NY", zipcode: "01234" };
    for (const choice of [b, a, { ...a, frame: "oak" }]) {
      const current = await (await checkout(request(choice))).json();
      expect(current.eventId).not.toBe(first.eventId);
      const stale = await simulate(request({ version: first.eventId, shipping }));
      expect(stale.status).toBe(409);
      expect(stale.headers.get("Cache-Control")).toContain("no-store");
      expect(await stale.text()).not.toContain(current.sessionId);
      expect(fulfillPaidPreview).not.toHaveBeenCalled();
    }
    const latest = job.checkout!;
    for (const version of [undefined, "", latest.sessionId, [latest.eventId]]) {
      expect((await simulate(request({ version, shipping }))).status).toBe(409);
    }
    expect(fulfillPaidPreview).not.toHaveBeenCalled();
    const ok = await simulate(request({ version: latest.eventId, shipping, amountCents: 1, pack: "two_pack" }));
    expect(ok.status).toBe(200);
    expect(fulfillPaidPreview).toHaveBeenCalledWith(expect.objectContaining({
      stripeSessionId: latest.sessionId, mockCheckoutVersion: latest.eventId,
    }));
    expect(job.checkout?.amountCents).toBe(9900);
    job.checkout!.amountCents = 1;
    expect((await simulate(request({ version: latest.eventId, shipping }))).status).toBe(409);
    expect(fulfillPaidPreview).toHaveBeenCalledOnce();
  });
});
