import { NextRequest } from "next/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { POST as checkout } from "@/app/api/checkout/route";
import { POST as track } from "@/app/api/tracking/route";
import { createCheckoutForPreview } from "@/lib/stripe-checkout";
import type { PreviewJob } from "@/lib/types";
import { middleware } from "@/middleware";

const io = vi.hoisted(() => ({ create: vi.fn(), read: vi.fn(), write: vi.fn() }));
vi.mock("next/headers", () => ({
  cookies: async () => ({ get: (name: string) => name === "posterlab_sid" ? { value: "cd".repeat(16) } : undefined }),
}));
vi.mock("stripe", () => ({
  default: class { checkout = { sessions: { create: io.create } }; },
}));
vi.mock("@/lib/jobs", () => ({
  readJob: io.read,
  writeJob: io.write,
  withJobLock: (_id: string, run: () => Promise<unknown>) => run(),
}));

const origin = "https://shop.example";
const previewId = "ab".repeat(16);
const firstTouch = { utm_source: "qa-first", utm_medium: "qa-medium", utm_content: "qa-content" };
const lastTouch = { utm_campaign: "qa-campaign", utm_term: "qa-term", fbclid: "qa-click", angle: "qa-angle" };
const fbp = "fb.1.1800000000123.987654321";
const fbc = "fb.1.1800000000123.qa-click";
const claimed = { analytics: true, ads: true };
const selection = { frame: "oak", pack: "two_pack", digitalBump: true };

beforeEach(() => {
  vi.clearAllMocks();
  vi.stubGlobal("fetch", vi.fn(async () => Response.json({ events_received: 1 })));
  vi.stubEnv("POSTERLAB_STUDIO", "0");
  vi.stubEnv("OPTIONAL_MEASUREMENT_ENABLED", "true");
  vi.stubEnv("NEXT_PUBLIC_APP_URL", origin);
  vi.stubEnv("META_PIXEL_ID", "123");
  vi.stubEnv("META_CAPI_ACCESS_TOKEN", "test-fixture");
  vi.stubEnv("META_CAPI_ENABLED", "true");
  vi.stubEnv("POSTHOG_API_KEY", "test-fixture");
  vi.stubEnv("STRIPE_SECRET_KEY", "sk_test_fixture");
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

describe("storefront privacy before an explicit choice", () => {
  it.each([
    ["?style=royal", false],
    ["?utm_source=qa&fbclid=qa-click", false],
    ["?utm_source=qa&fbclid=qa-click", true],
  ] as const)("does not set campaign cookies on %s with GPC %s", async (query, gpc) => {
    const response = await middleware(new NextRequest(origin + "/" + query, {
      headers: gpc ? { "Sec-GPC": "1" } : {},
    }));
    expect(response.status).toBe(200);
    expect(response.cookies.getAll().filter(({ name, value }) =>
      name.startsWith("pl_attr_") && value !== "",
    )).toEqual([]);
  });

  it.each([false, true])("ignores browser consent claims without a receipt (GPC %s)", async (gpc) => {
    const response = await track(new Request(origin + "/api/tracking", {
      method: "POST",
      headers: {
        origin, "content-type": "application/json", "sec-fetch-site": "same-origin",
        ...(gpc ? { "Sec-GPC": "1" } : {}),
      },
      body: JSON.stringify({
        event: "landing_view", event_id: "842a7b49-1b4c-4c85-b09b-abb8be1422df",
        distinct_id: "e67a23ec-dee6-41b6-9ff0-96ef39ec0a42", url: origin + "/",
        properties: { path: "/" }, attribution: lastTouch, consent: claimed, ...claimed,
      }),
    }));
    expect([200, 204, 403]).toContain(response.status);
    expect(fetch).not.toHaveBeenCalled();
  });

  it.each(["route", "service"])("keeps Stripe free of ad identifiers via the checkout %s", async (entry) => {
    const now = new Date();
    io.read.mockResolvedValue({
      id: previewId, status: "ready", styleId: "gallery", sessionId: "cd".repeat(16),
      createdAt: now.toISOString(), updatedAt: now.toISOString(),
      deleteAfter: new Date(now.getTime() + 3600000).toISOString(),
      uploads: [], fulfillmentStatus: "idle",
    } satisfies PreviewJob);
    io.create.mockResolvedValue({ id: "cs_test_checkout", url: "https://checkout.example/" });
    const input = {
      previewId, origin, selection, attribution: lastTouch, attributionState: { firstTouch, lastTouch },
      trackingContext: { fbp, fbc, userAgent: "qa-browser", ip: "192.0.2.10" },
    };

    if (entry === "route") {
      const response = await checkout(new Request(origin + "/api/checkout", {
        method: "POST",
        headers: {
          origin, "content-type": "application/json", cookie: `_fbp=${fbp}; _fbc=${fbc}`,
          "user-agent": "qa-browser", "x-forwarded-for": "192.0.2.10",
        },
        body: JSON.stringify({ ...input, ...selection, firstTouch, lastTouch, consent: claimed }),
      }));
      expect(response.status).toBe(200);
      expect(await response.json()).toMatchObject({ amountCents: 16400, mode: "stripe" });
    } else {
      // Regression guard if a caller passes a legacy context directly, bypassing the route.
      expect(await createCheckoutForPreview(input)).toMatchObject({ amountCents: 16400, mode: "stripe" });
    }
    expect(io.create).toHaveBeenCalledOnce();
    const [params] = io.create.mock.calls[0];
    expect(params.metadata).toMatchObject({ frame: "oak", pack: "two_pack", digital_bump: "true" });
    expect(JSON.stringify(params)).not.toMatch(/utm_|fbclid|\b_?fb[pc]\b|fb\.1\.|qa-|192\.0\.2\.10|visitor_id/i);
    expect(fetch).not.toHaveBeenCalled();
  });
});
