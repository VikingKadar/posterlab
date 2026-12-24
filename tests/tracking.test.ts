import { afterEach, describe, expect, it } from "vitest";
import {
  buildMetaCapiPayload,
  buildPostHogPayload,
  dispatchTrackingEvent,
  fbcFromFbclid,
  hashSha256,
  sanitizeClientProperties,
} from "@/lib/tracking";
import {
  META_EVENT_MAP,
  TRACKING_EVENT_NAMES,
  sanitizeAttribution,
} from "@/lib/tracking-events";

const ENV = {
  POSTHOG_API_KEY: process.env.POSTHOG_API_KEY,
  NEXT_PUBLIC_POSTHOG_KEY: process.env.NEXT_PUBLIC_POSTHOG_KEY,
  POSTHOG_HOST: process.env.POSTHOG_HOST,
  NEXT_PUBLIC_POSTHOG_HOST: process.env.NEXT_PUBLIC_POSTHOG_HOST,
  META_PIXEL_ID: process.env.META_PIXEL_ID,
  NEXT_PUBLIC_META_PIXEL_ID: process.env.NEXT_PUBLIC_META_PIXEL_ID,
  META_CAPI_ACCESS_TOKEN: process.env.META_CAPI_ACCESS_TOKEN,
  META_CAPI_ENABLED: process.env.META_CAPI_ENABLED,
  META_CAPI_TEST_EVENT_CODE: process.env.META_CAPI_TEST_EVENT_CODE,
  NEXT_PUBLIC_APP_URL: process.env.NEXT_PUBLIC_APP_URL,
};
afterEach(() => {
  for (const [key, value] of Object.entries(ENV)) {
    if (value === undefined) delete process.env[key];
    else process.env[key] = value;
  }
});

describe("canonical tracking contract", () => {
  it("keeps exactly the eight events and the approved Meta mapping", () => {
    expect([...TRACKING_EVENT_NAMES]).toEqual([
      "landing_view",
      "style_selected",
      "photo_upload_started",
      "photo_uploaded",
      "preview_generated",
      "variant_changed",
      "checkout_started",
      "order_completed",
    ]);
    expect(META_EVENT_MAP.landing_view?.name).toBe("PageView");
    expect(META_EVENT_MAP.style_selected?.name).toBe("ViewContent");
    expect(META_EVENT_MAP.photo_upload_started).toBeNull();
    expect(META_EVENT_MAP.photo_uploaded).toBeNull();
    expect(META_EVENT_MAP.preview_generated).toEqual({ name: "PreviewGenerated", custom: true });
    expect(META_EVENT_MAP.variant_changed).toBeNull();
    expect(META_EVENT_MAP.checkout_started?.name).toBe("InitiateCheckout");
    expect(META_EVENT_MAP.order_completed?.name).toBe("Purchase");
  });

  it("passes one identical UUID event_id to PostHog and Meta CAPI", async () => {
    process.env.POSTHOG_API_KEY = "phc_test";
    process.env.POSTHOG_HOST = "https://posthog.example";
    process.env.META_PIXEL_ID = "123456";
    process.env.META_CAPI_ACCESS_TOKEN = "capi-token";
    process.env.META_CAPI_ENABLED = "true";
    process.env.META_CAPI_TEST_EVENT_CODE = "TEST42";
    process.env.NEXT_PUBLIC_APP_URL = "https://posterlab.example";
    const calls: { url: string; body: Record<string, unknown> }[] = [];
    const fetchImpl = (async (url: string, init?: RequestInit) => {
      calls.push({ url: String(url), body: JSON.parse(String(init?.body)) as Record<string, unknown> });
      return new Response("{}", { status: 200 });
    }) as typeof fetch;
    const eventId = "11111111-1111-4111-8111-111111111111";
    const result = await dispatchTrackingEvent({
      event: "checkout_started",
      eventId,
      distinctId: "visitor-1",
      url: "https://posterlab.example/preview/abc",
      properties: { value: 114, currency: "USD", items: ["Framed", "Digital"] },
      userData: { email: "Maya@Example.com ", ip: "203.0.113.5", visitorId: "visitor-1", fbp: "fb.1.1.2", fbc: "fb.1.1.click" },
      timestampMs: 1797868800000,
      fetchImpl,
    });
    expect(result).toMatchObject({ eventId, posthog: "sent", meta: "sent" });
    expect(calls).toHaveLength(2);
    const posthog = calls.find((call) => call.url.startsWith("https://posthog.example"));
    const meta = calls.find((call) => call.url.startsWith("https://graph.facebook.com"));
    expect(posthog?.url).toBe("https://posthog.example/capture/");
    expect(posthog?.body.event).toBe("checkout_started");
    expect(posthog?.body.distinct_id).toBe("visitor-1");
    expect((posthog?.body.properties as Record<string, unknown>).distinct_id).toBe("visitor-1");
    expect((posthog?.body.properties as Record<string, unknown>).event_id).toBe(eventId);
    expect((posthog?.body.properties as Record<string, unknown>).$insert_id).toBe(eventId);
    expect((posthog?.body.properties as Record<string, unknown>).utm_source).toBeUndefined();
    expect(meta?.url).toBe("https://graph.facebook.com/v24.0/123456/events");
    expect(meta?.body.access_token).toBe("capi-token");
    expect(meta?.body.test_event_code).toBe("TEST42");
    const event = (meta?.body.data as Record<string, unknown>[])[0]!;
    expect(event.event_name).toBe("InitiateCheckout");
    expect(event.event_id).toBe(eventId);
    expect((event.custom_data as Record<string, unknown>).value).toBe(114);
    const user = event.user_data as Record<string, unknown>;
    expect(user.em).toEqual([hashSha256("Maya@Example.com ")]);
    expect(user.external_id).toEqual([hashSha256("visitor-1")]);
    expect(JSON.stringify(calls)).not.toContain("Maya@Example.com");
  });

  it("builds Purchase only from server-side data with hashed email and external_id", () => {
    process.env.META_PIXEL_ID = "123456";
    process.env.META_CAPI_ACCESS_TOKEN = "capi-token";
    delete process.env.META_CAPI_TEST_EVENT_CODE;
    const payload = buildMetaCapiPayload({
      event: "order_completed",
      eventId: "22222222-2222-4222-8222-222222222222",
      url: "https://posterlab.example/success?session_id=s",
      properties: { value: 149, currency: "USD", order_id: "plabc" },
      userData: { email: "Buyer@Example.com", visitorId: "visitor-2" },
      timestampMs: 1797868800000,
    });
    expect(payload).not.toBeNull();
    const event = (payload?.data as Record<string, unknown>[])[0]!;
    expect(event.event_name).toBe("Purchase");
    expect(event.event_id).toBe("22222222-2222-4222-8222-222222222222");
    expect(event.event_time).toBe(1797868800);
    expect(event.action_source).toBe("website");
    const user = event.user_data as Record<string, unknown>;
    expect(user.em).toEqual([hashSha256("buyer@example.com")]);
    expect(user.external_id).toEqual([hashSha256("visitor-2")]);
  });

  it("does not build client-configured Meta data for non-Meta events", () => {
    expect(buildMetaCapiPayload({ event: "variant_changed", eventId: "x", properties: { frame: "black" } })).toBeNull();
    expect(buildPostHogPayload({ event: "variant_changed", eventId: "x", distinctId: "v", properties: { frame: "black", pack: "single", digital_bump: false } }).properties.event_id).toBe("x");
  });

  it("only accepts allowed properties, attribution keys and UUID-like event ids", () => {
    expect(sanitizeClientProperties("variant_changed", {
      frame: "oak",
      pack: "two_pack",
      digital_bump: false,
      secret: "drop me",
    })).toEqual({ frame: "oak", pack: "two_pack", digital_bump: false });
    expect(sanitizeClientProperties("preview_generated", { style: "royal", preview_num: 2, load_time_ms: 15120 })).toEqual({
      style: "royal",
      preview_num: 2,
      load_time_ms: 15120,
    });
    expect(sanitizeAttribution({
      utm_source: "Meta",
      utm_medium: "paid_social",
      fbclid: "click-id",
      fbclid_ts: 123,
      evil: "nope",
    })).toEqual({ utm_source: "Meta", utm_medium: "paid_social", fbclid: "click-id", fbclid_ts: 123 });
    expect(fbcFromFbclid("click", 100)).toBe("fb.1.100.click");
  });
});
