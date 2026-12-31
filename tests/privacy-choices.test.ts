import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { GET, POST } from "@/app/api/privacy/route";
import { POST as track } from "@/app/api/tracking/route";
import { requestGrant, resolveGrant, TTL } from "@/lib/privacy-store";
import { sendOrderTracking } from "@/lib/fulfillment";
import { setRedisForTests } from "@/lib/redis";
import { MemoryRedisLike } from "./support/memory-redis";
import type { PreviewJob } from "@/lib/types";

const origin = "https://shop.example";
const memory = new MemoryRedisLike();
const calls: { url: string; body: string }[] = [];
const fetcher = vi.fn(async (url: string, init: RequestInit) => {
  calls.push({url, body: String(init.body)});
  return new Response("{}", {status:200});
});
beforeEach(() => {
  calls.length = 0;
  setRedisForTests(memory);
  vi.stubGlobal("fetch", fetcher);
  vi.stubEnv("OPTIONAL_MEASUREMENT_ENABLED","true");
  vi.stubEnv("NEXT_PUBLIC_APP_URL",origin);
  vi.stubEnv("META_PIXEL_ID","123");
  vi.stubEnv("META_CAPI_ACCESS_TOKEN","fixture");
  vi.stubEnv("META_CAPI_ENABLED","true");
  vi.stubEnv("POSTHOG_API_KEY","fixture");
});
afterEach(() => {
  setRedisForTests(null);
  vi.useRealTimers(); vi.unstubAllEnvs(); vi.unstubAllGlobals(); vi.restoreAllMocks();
});

function req(cookie = "", body?: unknown, extras = {}, path = "/api/privacy") {
  return new Request(origin + path, { method:body ? "POST" : "GET",
    headers:{origin, "content-type":"application/json", cookie, ...extras},
    body:body ? JSON.stringify(body) : undefined });
}
async function choose(analytics: boolean, ads: boolean, previous = "", extras = {}) {
  const res = await POST(req(previous, {analytics, ads}, extras));
  expect(res.status).toBe(200);
  expect(res.headers.get("cache-control")).toContain("no-store");
  const set = res.headers.get("set-cookie")!;
  expect(set).toMatch(/HttpOnly/i);
  expect(set).toMatch(/SameSite=lax/i);
  expect(set).toContain("Secure");
  return set.split(";")[0];
}
function visit(cookie: string, path = "/", extras = {}) {
  return track(req(cookie, {event:"landing_view",path, distinct_id:"fake-contact",
    properties:{email:"private@invalid.test"},attribution:{utm_source:"unwanted"}}, extras, "/api/tracking"));
}
async function checkout(cookie: string) {
  const grant = await requestGrant(req(cookie).headers);
  return {paidAt:"2026-12-29T11:00:00Z", sessionId:"operational-id", styleId:"gallery",
    shipping:{email:"private@invalid.test"}, checkout:{mode:"stripe", sessionId:"cs_live_fixture",
      amountCents:9900, privacyRef:grant?.ref, selection:{frame:"black", pack:"single", digitalBump:false},
      tracking:{ip:"192.0.2.1",fbp:"old-facebook-cookie",userAgent:"legacy-browser"}}} as PreviewJob;
}
const send = (job: PreviewJob) => sendOrderTracking(job, async ()=>{});

describe("purpose-specific first-party decisions", () => {
  it.each([[false,false],[true,false],[false,true],[true,true]])("analytics %s and ads %s", async (a,b) => {
    const cookie = await choose(a,b);
    const read = await GET(req(cookie));
    expect(await read.json()).toMatchObject({decided:true, analytics:a, ads:b});
    await visit(cookie);
    await send(await checkout(cookie));
    expect(calls.filter(c=>c.url.includes("posthog"))).toHaveLength(a ? 2 : 0);
    expect(calls.filter(c=>c.url.includes("facebook"))).toHaveLength(b ? 2 : 0);
    for(const {body} of calls) {
      expect(body).not.toContain(cookie.split("=")[1]);
      expect(body).not.toMatch(/private@|fake-contact|unwanted|operational-id|old-facebook|192\.0\.2\.1|legacy-browser|cs_live_fixture|"em":/);
    }
  });

  it("defaults off on missing, stale or invalid choices", async () => {
    for (const token of ["","pl_choices=forged","pl_choices=1%zz"]) {
      expect(await (await GET(req(token))).json()).toMatchObject({ads:false,analytics:false,decided:false});
      await visit(token);
    }
    vi.useFakeTimers();
    const cookie = await choose(true,true);
    const job = await checkout(cookie);
    vi.setSystemTime(Date.now()+TTL*1000+1);
    await send(job);
    await visit(cookie);
    expect(calls).toHaveLength(0);
  });

  it("allows only the actual host and port when Next normalizes loopback", async () => {
    for (const [source,status] of [["http://127.0.0.1:3280",200],["http://127.0.0.1:9999",403],["http://localhost:3280",403]] as const) {
      const result = await POST(new Request("http://localhost:3280/api/privacy", {method:"POST",
        headers:{origin:source, host:"127.0.0.1:3280","content-type":"application/json"},
        body: JSON.stringify({analytics:false,ads:false})}));
      expect(result.status).toBe(status);
    }
  });

  it("requires a same-origin choice with two booleans", async () => {
    expect((await POST(req("",{ads:true,analytics:true},{origin:"https://other.invalid"}))).status).toBe(403);
    expect((await POST(req("",{ads:"true",analytics:true}))).status).toBe(400);
    expect((await POST(req("",{ads:true}))).status).toBe(400);
  });

  it.each(["sec-gpc","x-pl-gpc"])("honors %s across checkout and later sends",async header=>{
    const cookie = await choose(true,true);
    const job = await checkout(cookie);
    const signal = {[header]:"1"};
    const read = await GET(req(cookie,undefined,signal));
    expect(await read.json()).toMatchObject({analytics:true,ads:false,gpc:true});
    await visit(cookie);
    await send(job);
    const next = await choose(true,true,cookie,signal);
    await visit(next);
    expect(calls).toHaveLength(3);
    expect(calls.every(c=>c.url.includes("posthog"))).toBe(true);
  });

  it("revokes a queued order and cannot revive it by accepting later",async()=>{
    const first = await choose(true,true);
    const job = await checkout(first);
    const no = await choose(false,false,first);
    await choose(true,true,no);
    expect(await resolveGrant(job.checkout?.privacyRef)).toBeNull();
    await send(job);
    await visit(first);
    expect(calls).toHaveLength(0);
    expect(job.orderTracking?.meta?.status).toBe("skipped");
    expect(job.orderTracking?.posthog?.status).toBe("skipped");
  });

  it("stops a later destination on withdrawal during dispatch",async()=>{
    const cookie = await choose(true,true);
    const job = await checkout(cookie);
    fetcher.mockImplementationOnce(async (url, init)=>{
      calls.push({url,body:String(init.body)});
      await choose(false,false,cookie);
      return new Response("{}");
    });
    await send(job);
    await send(job);
    expect(calls).toHaveLength(1);
    expect(job.orderTracking?.posthog?.status).toBe("skipped");
  });

  it("keeps all measurements closed for private paths, mock/test and unfamiliar funnels",async()=>{
    const cookie = await choose(true,true);
    for (const path of ["/create","/success","/order-status","/preview/abcdef","/studio/memorial","/privacy?email=x","//other.test"]) await visit(cookie,path);
    const job = await checkout(cookie);
    await send({...job, styleId:"memorial"});
    await send({...job, checkout:{...job.checkout!,sessionId:"cs_test_fixture"}});
    await send({...job, checkout:{...job.checkout!,mode:"mock"}});
    await send({...job, checkout:{...job.checkout!,amountCents:0}});
    vi.stubEnv("OPTIONAL_MEASUREMENT_ENABLED","false");
    await send(job); await visit(cookie);
    expect(calls).toHaveLength(0);
  });

  it("fails closed when the receipt store is unavailable",async()=>{
    const cookie = await choose(true,true);
    const job = await checkout(cookie);
    vi.spyOn(memory,"get").mockRejectedValue(new Error("offline"));
    await send(job);
    await visit(cookie);
    expect(calls).toHaveLength(0);
  });
});
