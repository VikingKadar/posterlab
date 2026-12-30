import { afterEach, describe, expect, it, vi } from "vitest";
import { sendOrderTracking } from "@/lib/fulfillment";
import { recordPublicVisit } from "@/lib/tracking-client";
import { saveChoice, requestGrant } from "@/lib/privacy-store";
import { allowAnalyticsScripts, scrubAnalyticsUrls } from "@/lib/analytics-url";
import { sanitizeAttribution } from "@/lib/tracking-events";
import { buildPostHogPayload, buildMetaCapiPayload } from "@/lib/tracking";
import { parseTouch, touchFromSearch } from "@/lib/attribution";
import { buildPurchase } from "@/server/meta-capi";
import type { PreviewJob } from "@/lib/types";
vi.mock("@/lib/jobs", () => ({ writeJob:vi.fn(), readJob:vi.fn(), withJobLock:vi.fn() }));

const preview = "fb45c1f5390a4b1a9c1c3ba44c873e51";
const session = "cs_live_fixture_DO_NOT_SEND";
const origin = "https://shop.example";
const success = origin+"/success?session_id="+session+"#private";
const recovery = origin+"/preview/"+preview+"?r=private-signature";
const args = { event: "order_completed" as const, eventId:"event", distinctId:"visitor", url:success,
  referrer:recovery, properties:{value:164, currency:"USD",path:"/preview/"+preview,referrer:recovery} };

afterEach(()=>{ vi.unstubAllEnvs(); vi.unstubAllGlobals(); vi.restoreAllMocks(); });
function safe(data:unknown) {
  expect(JSON.stringify(data)).not.toMatch(/DO_NOT_SEND|private-signature|session_id=|#private/);
  expect(JSON.stringify(data)).not.toContain(preview);
}

describe("checkout privacy at the final destination",()=>{
  it("uses only the first-party relay, only on public pages with permission", () => {
    const fbq = vi.fn();
    const location = new URL(origin);
    const relay = vi.fn(async () => new Response(null, {status:204}));
    vi.stubGlobal("document", { referrer: "" });
    vi.stubGlobal("window", { location, fbq });
    vi.stubGlobal("fetch", relay);
    for (const href of [success, recovery, origin+"/create", origin+"/order-status"]) {
      location.href = href;
      recordPublicVisit({analytics:true,ads:true});
    }
    location.href = origin;
    recordPublicVisit({analytics:false,ads:false});
    expect(relay).not.toHaveBeenCalled();
    recordPublicVisit({analytics:true,ads:false});
    expect(relay).toHaveBeenCalledOnce();
    expect(relay).toHaveBeenCalledWith("/api/tracking",expect.objectContaining({referrerPolicy:"no-referrer"}));
    expect(fbq).not.toHaveBeenCalled();
  });
  it.each([success,recovery,origin+"/order-status",origin+"/checkout/mock?preview="+preview,
    origin+"/create?session_id="+session,origin+"/?utm_campaign="+encodeURIComponent(recovery)])(
    "disables browser scripts on a private page %#",url=>{
      expect(allowAnalyticsScripts(url)).toBe(false);
    });
  it("allows normal public links and blocks a sensitive browser referrer",()=>{
    expect(allowAnalyticsScripts(origin+"/create?style=gallery")).toBe(false);
    expect(allowAnalyticsScripts(origin+"/custom-dog-portrait")).toBe(true);
    expect(allowAnalyticsScripts(origin,success)).toBe(false);
    const data={session_id:session, landing_path:recovery, $current_url:success, $initial_referrer:recovery, title:encodeURIComponent(success)};
    scrubAnalyticsUrls(data);
    safe(data);
    expect(data).toEqual({landing_path:origin+"/preview",$current_url:origin+"/success",$initial_referrer:origin});
    expect(sanitizeAttribution({utm_content:encodeURIComponent(recovery),utm_source:"ig"})).toEqual({utm_source:"ig"});
  });
  it("strips private links even if server code bypasses the client sanitizer",()=>{
    const data = { $set_once: { $initial_current_url: success, campaign: [recovery] }, link: "https://checkout.stripe.com/c/pay/private-signature" };
    scrubAnalyticsUrls(data);
    safe(data);
    expect(data.$set_once.$initial_current_url).toBe(origin + "/success");
    const posthog = buildPostHogPayload(args);
    expect(posthog.properties).toMatchObject({$current_url:origin+"/success",$referrer:origin,path:"/preview",referrer:origin,value:164});
    safe(posthog);
    const meta = buildMetaCapiPayload({...args,url:recovery});
    expect((meta?.data as Record<string,unknown>[])[0].event_source_url).toBe(origin+"/preview");
    safe(meta);
  });
  it("does not keep preview tokens in a new or restored campaign",()=>{
    expect(touchFromSearch("?utm_source=ig","/preview/"+preview)).toMatchObject({landing_path:"/preview",utm_source:"ig"});
    expect(touchFromSearch("?angle="+encodeURIComponent(success)+"&style="+encodeURIComponent(recovery))).toEqual({});
    const restored=parseTouch(JSON.stringify({landing_path:recovery,utm_source:"ig",angle:success,style:recovery}));
    safe(restored);
    expect(restored.utm_source).toBe("ig");
  });
  it("keeps the secondary CAPI builder free from session-based identifiers",()=>{
    const input={checkoutSessionId:session,paidAtUnix:1797890000,orderId:"reference",valueUsd:99,contentIds:["framed"],quantity:1,buyer:{},ctx:{sourceUrl:recovery,userAgent:"QA"}};
    const event=buildPurchase(input);
    safe(event);
    expect(event.event_id).toBe(buildPurchase(input).event_id);
    expect(event.event_id).not.toBe(buildPurchase({...input,checkoutSessionId:"other"}).event_id);
  });
  it("sends a clean and stable order through both destinations even after a timeout",async()=>{
    vi.stubEnv("NEXT_PUBLIC_APP_URL",origin);
    vi.stubEnv("POSTHOG_API_KEY","test-fixture");
    vi.stubEnv("META_PIXEL_ID","123");
    vi.stubEnv("META_CAPI_ACCESS_TOKEN","test-fixture");
    vi.stubEnv("META_CAPI_ENABLED","true");
    vi.spyOn(console,"error").mockImplementation(()=>{});
    const requests: Record<string,unknown>[]=[];
    vi.stubGlobal("fetch",vi.fn(async (_url:string,options: RequestInit)=>{
      requests.push(JSON.parse(String(options.body)));
      return new Response(JSON.stringify({events_received:1}), {status:requests.length<=2?503:200});
    }));
    vi.stubEnv("OPTIONAL_MEASUREMENT_ENABLED","true");
    const token = await saveChoice("", {analytics:true, ads:true});
    const grant = await requestGrant(new Headers({cookie:"pl_choices="+token}));
    expect(grant?.ref).toBeTruthy();
    const job = {id:preview, paidAt:"2026-12-22T10:01:00Z",styleId:"gallery",sessionId:"visitor",
      checkout:{mode:"stripe",privacyRef:grant!.ref,eventId:"checkout-id",amountCents:16400,sessionId:session,
        selection:{frame:"oak",pack:"two_pack",digitalBump:true,digitalOnly:false}}} as PreviewJob;
    await sendOrderTracking(job);
    const first=job.orderTracking!.purchaseEventId;
    expect(job.orderTracking!.posthog?.status).toBe("failed");
    await sendOrderTracking(job);
    await sendOrderTracking(job);
    expect(requests).toHaveLength(4);
    expect(first).toBeTruthy();
    expect(first).not.toBe("checkout-id");
    expect(job.orderTracking!.purchaseEventId).toBe(first);
    expect(job.orderTracking!.posthog?.status).toBe("sent");
    expect(job.orderTracking!.meta?.status).toBe("sent");
    safe(requests);
    for(const request of requests) {
      const row = request.properties ?? (request.data as object[])[0];
      expect(row).toMatchObject({event_id:first});
    }
  });
});
