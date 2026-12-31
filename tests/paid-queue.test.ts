import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import Stripe from "stripe";
import { PDFDocument } from "pdf-lib";
import sharp from "sharp";
import { POST as webhook } from "@/app/api/stripe/webhook/route";
import { POST as worker } from "@/app/api/jobs/fulfill/route";
import { RedisJobStore, setJobStoreForTests } from "@/lib/job-store";
import { readJob, writeJob } from "@/lib/jobs";
import { createCheckoutForPreview } from "@/lib/stripe-checkout";
import { MemoryRedisLike } from "./support/memory-redis";
import type { PaidOrder } from "@/server/fulfillment-steps";
import type { PreviewJob } from "@/lib/types";

const io = vi.hoisted(() => ({
  redis: vi.fn(), publish: vi.fn(), confirm: vi.fn(), print: vi.fn(), scale: vi.fn(), read: vi.fn(), write: vi.fn(),
}));
vi.mock("@upstash/redis", () => ({ Redis: { fromEnv: io.redis } }));
vi.mock("@upstash/qstash", () => ({
  Client: class { publishJSON = io.publish; },
  Receiver: class { verify = async () => true; },
}));
vi.mock("@/lib/topaz", () => ({ upscaleApprovedPreview: io.scale }));
vi.mock("@/lib/email", () => ({ sendOrderConfirmationEmail: io.confirm }));
vi.mock("@/lib/storage", () => ({ readDataFile: io.read, writeDataFile: io.write }));
vi.mock("@/lib/artelo", async (importOriginal) => ({
  ...await importOriginal<typeof import("@/lib/artelo")>(), createArteloOrder: io.print,
}));

const previewId = "ab".repeat(16);
const a = "cs_test_A";
const b = "cs_test_B";
const stripe = new Stripe("sk_test_fixture");
const paidAt = Math.floor(Date.now()/1000)-7200;
let redis: MemoryRedisLike;
beforeEach(async () => {
  vi.resetAllMocks();
  vi.spyOn(console,"error").mockImplementation(() => {});
  vi.stubGlobal("fetch", vi.fn(async () => { throw new Error("NETWORK_DISABLED"); }));
  for (const key of ["STRIPE_SECRET_KEY","ARTELO_API_KEY","META_CAPI_ACCESS_TOKEN","POSTHOG_API_KEY","NEXT_PUBLIC_POSTHOG_KEY"]) vi.stubEnv(key,"");
  for (const key of ["QSTASH_CURRENT_SIGNING_KEY","QSTASH_NEXT_SIGNING_KEY","QSTASH_TOKEN","STRIPE_WEBHOOK_SECRET","UPSTASH_REDIS_REST_TOKEN","UPSTASH_REDIS_REST_URL"]) vi.stubEnv(key,"fixture");
  redis = new MemoryRedisLike();
  io.redis.mockReturnValue(redis);
  setJobStoreForTests(new RedisJobStore(redis));
  io.read.mockResolvedValue(await sharp({ create: {width:90,height:120,channels:3,background:"white"} }).png().toBuffer());
  io.confirm.mockResolvedValue({status:"stored",provider:"local"});
  io.scale.mockResolvedValue({bytes:Buffer.from("print"),provider:"local",model:"qa"});
  io.print.mockResolvedValue({id:"test",mode:"mock",isTestOrder:true,status:"Ignored",orderId:"test"});
  const createdAt = new Date(paidAt*1000).toISOString();
  const file = { relativePath:"sample", mimeType:"image/jpeg", bytes:123 };
  await writeJob({ id:previewId, createdAt, updatedAt:createdAt, deleteAfter:createdAt,
    sessionId:"visitor", styleId:"gallery", uploads:[], status:"ready", preview:file, originalPreview:file,
    fulfillmentStatus:"idle", checkout:{mode:"stripe", sessionId:"cs_test_C", url:"unrelated", eventId:"other", amountCents:9900,
      selection:{frame:"black",pack:"single",digitalBump:false},tracking:{userAgent:"other-device"}} } satisfies PreviewJob);
});
afterEach(() => {
  vi.useRealTimers();
  setJobStoreForTests(null);
  vi.restoreAllMocks(); vi.unstubAllEnvs(); vi.unstubAllGlobals();
});

function pay(id: string, amount = 9900, time = paidAt, status = "paid", eventType = "checkout.session.completed", currency = "usd", extra: Record<string,unknown> = {}) {
  const payload = JSON.stringify({id:"evt_"+time+"_"+id, type:eventType, created:time, livemode:false, data:{object:{
    id, payment_intent: "pi_"+id, amount_total:amount, currency, payment_status:status, livemode:false,
    metadata:{preview_id:previewId,frame:id===a?"oak":"black",pack:amount>=14900?"two_pack":"single",
      digital_only:String(amount===2900),digital_bump:String(amount===11400||amount===16400),event_id:"event_"+id},
    customer_details:{name:id,email:"qa@example.com"},collected_information:{shipping_details:{
      name:id,address:{line1:"100 Main St",city:"Miami",state:"FL",postal_code:"33101",country:"US"}}},
    ...extra,
  }}});
  const signature = stripe.webhooks.generateTestHeaderString({payload,secret:"fixture"});
  return webhook(new Request("http://localhost/api/stripe/webhook",{method:"POST",body:payload,headers:{"stripe-signature":signature}}));
}
function work(phase:string,id=a) {
  return worker(new Request("http://localhost/api/jobs/fulfill",{method:"POST",body:JSON.stringify({checkoutSessionId:id,phase})}));
}
const getJob = async () => (await readJob(previewId))!;
const ledger = async (id:string) => redis.get<PaidOrder>("order:"+id);

describe("signed Stripe delivery through the queue routes with local test doubles", () => {
  it("rejects a bad signature and non-USD event before recording or publishing",async()=>{
    const request = new Request("http://localhost/api/stripe/webhook", {
      method:"POST", body:"{}", headers:{"stripe-signature":"invalid-fixture"},
    });
    expect((await webhook(request)).status).toBe(400);
    expect((await pay(a,9900,paidAt,"paid","checkout.session.completed","eur")).status).toBe(400);
    expect((await getJob()).paidAt).toBeUndefined();
    expect(io.publish).not.toHaveBeenCalled();
  });
  it("does not allow checkout C to replace A after the initial unpaid read",async()=>{
    const store = new RedisJobStore(redis);
    setJobStoreForTests(store);
    const preview = await getJob();
    preview.deleteAfter = new Date(Date.now()+3600_000).toISOString();
    await writeJob(preview);
    vi.spyOn(store,"readJob").mockImplementationOnce(async()=>{
      await pay(a);
      return preview;
    });
    await expect(createCheckoutForPreview({previewId,origin:"http://localhost",selection:{pack:"two_pack"}}))
      .rejects.toThrow(/paid/i);
    const current=await getJob();
    expect(current.checkout).toMatchObject({sessionId:a,amountCents:9900});
    expect(current.paidSessions).toHaveLength(1);
    expect(await store.findJobByCheckoutSession("cs_test_C")).toBeNull();
  });
  it("replays the original order after 48 simulated hours with no new side effects",async()=>{
    await pay(a); await work("prepare"); await work("artelo");
    const later = Date.now()+48*3600_000;
    vi.useFakeTimers({toFake:["Date"]});
    vi.setSystemTime(later);
    await pay(a,9900,Math.floor(later/1000)); await work("prepare"); await work("artelo");
    expect(io.confirm).toHaveBeenCalledOnce();
    expect(io.scale).toHaveBeenCalledOnce();
    expect(io.print).toHaveBeenCalledOnce();
    expect((await ledger(a))?.paidAtUnix).toBe(paidAt);
  });
  it.each([2900,9900,11400,14900,16400])("fulfills %i cents once despite A B B A and duplicate workers", async amount => {
    for (const result of [await pay(a,amount),await pay(b),await pay(b),await pay(a,amount,paidAt+10)]) expect(result.status).toBe(200);
    expect(io.publish.mock.calls.map(([message])=>message.body.checkoutSessionId)).toEqual([a,a]);
    expect(await ledger(b)).toBeNull();
    expect((await ledger(a))?.paidAtUnix).toBe(paidAt);
    expect((await work("prepare")).status).toBe(200);
    expect((await work("prepare")).status).toBe(200);
    expect(io.confirm).toHaveBeenCalledTimes(1);
    expect(io.scale).toHaveBeenCalledTimes(1);
    const pdf = await PDFDocument.load(io.write.mock.calls.find(([key])=>key.endsWith(".pdf"))![1]);
    if (amount === 2900) {
      expect(pdf.getSubject()).toBe("Your digital portrait");
      expect(io.publish).toHaveBeenCalledTimes(2);
      expect(io.print).not.toHaveBeenCalled();
    } else {
      expect((await work("artelo")).status).toBe(200);
      expect((await work("artelo")).status).toBe(200);
      expect(io.print).toHaveBeenCalledTimes(1);
      expect(io.print.mock.calls[0][0].items.map((item:{quantity:number})=>item.quantity)).toEqual([amount>=14900?2:1]);
    }
    const job=await getJob();
    expect(job.paidSessions).toHaveLength(2);
    expect(job).toMatchObject({shipping:{name:a},checkout:{amountCents:amount,sessionId:a,url:"",eventId:"event_"+a},fulfillmentStatus:"ordered"});
    expect(job.paidSessions?.[1]).toMatchObject({needsReview:true,paymentIntentId:"pi_"+b});
    expect(job.orderEmail?.sentAt).toBeUndefined();
    expect(fetch).not.toHaveBeenCalled();
  });
  it.each(["record","publish"])("resumes only A after %s failed", async point => {
    const original = redis.set.bind(redis);
    if (point==="record") {
      let failed=false;
      vi.spyOn(redis,"set").mockImplementation(async (key,value,opts)=>{
        if (!failed && key==="order:"+a) { failed=true; throw new Error("simulated crash"); }
        return original(key,value,opts);
      });
    } else io.publish.mockRejectedValueOnce(new Error("simulated crash"));
    await expect(pay(a)).rejects.toThrow("simulated crash");
    expect((await getJob()).paidAt).toBe(new Date(paidAt*1000).toISOString());
    await pay(b); await pay(b); await pay(a,9900,paidAt+100);
    expect(await ledger(b)).toBeNull();
    expect((await ledger(a))?.paidAtUnix).toBe(paidAt);
    await work("prepare"); await work("artelo");
    expect(io.print).toHaveBeenCalledOnce();
    expect(io.publish.mock.calls.every(([msg])=>msg.body.checkoutSessionId===a)).toBe(true);
  });
  it("preserves B and cancellation when upscale finishes late",async()=>{
    await pay(a);
    io.scale.mockImplementationOnce(async()=>{
      await pay(b);
      const job = await getJob();
      await writeJob({...job, cancelledAt:new Date().toISOString(),fulfillmentStatus:"cancelled"});
      return { bytes:Buffer.from("late"), provider:"local",model:"qa" };
    });
    await work("prepare");
    await pay(a);
    const job=await getJob();
    expect(job.paidSessions).toHaveLength(2);
    expect(job.fulfillmentStatus).toBe("cancelled");
    expect(job.print).toBeUndefined();
    expect(io.publish).toHaveBeenCalledTimes(1);
    await work("artelo");
    expect(io.print).not.toHaveBeenCalled();
  });
  it("holds a prepared order if a refund response is uncertain",async()=>{
    await pay(a);
    await work("prepare");
    await writeJob({...await getJob(),refundRequestedAt:new Date().toISOString()});
    expect((await work("artelo")).status).toBe(500);
    expect(io.print).not.toHaveBeenCalled();
  });
  it("resumes an already submitted upscale after a timeout",async()=>{
    await pay(a);
    io.scale.mockImplementationOnce(async (_bytes, opts)=>{
      await opts.onSubmitted("existing-process");
      throw new Error("response timeout");
    });
    expect((await work("prepare")).status).toBe(500);
    expect((await work("prepare")).status).toBe(200);
    expect(io.scale.mock.calls[1][1].resumeProcessId).toBe("existing-process");
    expect(io.confirm).toHaveBeenCalledOnce();
  });
  it("rejects unknown phases and refuses early printing even after preparation",async()=>{
    await pay(a,9900,Math.floor(Date.now()/1000));
    expect((await work("unknown")).status).toBe(400);
    expect((await work("artelo")).status).toBe(500);
    await work("prepare");
    expect((await work("artelo")).status).toBe(500);
    expect(io.print).not.toHaveBeenCalled();
    expect(io.publish.mock.calls.at(-1)?.[0].delay).toBeGreaterThan(3500);
  });
  it("blocks an already queued secondary payment before any downstream action",async()=>{
    await pay(a); await pay(b);
    await redis.set("order:"+b,{...await ledger(a),checkoutSessionId:b});
    await work("prepare",b); await work("artelo",b);
    expect(io.confirm).not.toHaveBeenCalled();
    expect(io.scale).not.toHaveBeenCalled();
    expect(io.print).not.toHaveBeenCalled();
    expect(io.publish).toHaveBeenCalledTimes(1);
  });
  it("waits for async payment and quarantines inconsistent prices even on a conflicting retry",async()=>{
    expect((await pay(a,9900,paidAt,"unpaid")).status).toBe(200);
    expect((await pay(a,9800)).status).toBe(400);
    expect(io.publish).not.toHaveBeenCalled();
    expect((await pay(a,9900,paidAt+15,"paid","checkout.session.async_payment_succeeded")).status).toBe(400);
    expect(await redis.smembers("payment-holds")).toEqual([a]);
    expect(await redis.get("payment-hold:"+a)).toMatchObject({amountCents:9800,reason:"PRICE"});
    expect(io.publish).not.toHaveBeenCalled();
    expect((await pay(b,9900,paidAt+15,"paid","checkout.session.async_payment_succeeded")).status).toBe(400);
    expect(await redis.get("payment-hold:"+b)).toMatchObject({amountCents:9900,reason:"RECEIPT_CONFLICT"});
    await expect(createCheckoutForPreview({previewId,origin:"http://localhost"})).rejects.toThrow(/review/);
    expect(io.publish).not.toHaveBeenCalled();
  });
  it("accepts a delayed success after a pending session with no price conflict",async()=>{
    expect((await pay(a,9900,paidAt,"unpaid")).status).toBe(200);
    expect(io.publish).not.toHaveBeenCalled();
    expect((await pay(a,9900,paidAt+15,"paid","checkout.session.async_payment_succeeded")).status).toBe(200);
    expect(io.publish).toHaveBeenCalledOnce();
  });
  it.each([{amount_total:9800},{metadata:{}},{payment_intent:"pi_different"},{metadata:{preview_id:"ee".repeat(16)}}])("holds a prepared order without recording the print as done for %j",async(extra)=>{
    await pay(a);
    await work("prepare");
    expect((await pay(a,9900,paidAt,"paid","checkout.session.completed","usd",extra)).status).toBe(400);
    expect(await getJob()).toMatchObject({paymentHold:true,needsReview:true,checkout:{amountCents:9900}});
    expect((await work("artelo")).status).toBe(500);
    expect((await ledger(a))?.steps.artelo).toBeUndefined();
    expect(io.print).not.toHaveBeenCalled();
  });
  it("refuses to print or checkpoint steps if the hold is durable but the job flag write failed",async()=>{
    await pay(a);
    await redis.set("payment-hold:"+a,{reason:"PRICE"});
    expect((await work("prepare")).status).toBe(500);
    expect((await ledger(a))?.steps).toEqual({});
    expect(io.confirm).not.toHaveBeenCalled();
    expect(io.scale).not.toHaveBeenCalled();
  });
  it("does not acknowledge or dispatch an anomaly when the review store is unavailable",async()=>{
    const set = redis.set.bind(redis);
    let failed = false;
    vi.spyOn(redis,"set").mockImplementation(async (key,value,opts)=>{
      if (key==="payment-hold:"+a && !failed) { failed=true; throw new Error("review store unavailable"); }
      return set(key,value,opts);
    });
    await expect(pay(a,9800)).rejects.toThrow("review store unavailable");
    expect(await ledger(a)).toBeNull();
    expect((await pay(a,9800)).status).toBe(400);
    expect(await redis.get("payment-hold:"+a)).toMatchObject({amountCents:9800,reason:"PRICE"});
    expect(await redis.smembers("payment-holds")).toEqual([a]);
    expect(io.publish).not.toHaveBeenCalled();
  });
  it("keeps a single receipt and stops printing on concurrent conflicting amounts",async()=>{
    const both = await Promise.all([pay(a),pay(a,9900,paidAt,"paid","checkout.session.completed","usd",{
      amount_subtotal:9900,amount_total:10692,total_details:{amount_tax:792,amount_shipping:0,amount_discount:0}
    })]);
    expect(both.map(r=>r.status).sort()).toEqual([200,400]);
    expect((await getJob()).paidSessions).toHaveLength(1);
    expect(await redis.smembers("payment-holds")).toEqual([a]);
    expect((await work("prepare")).status).toBe(500);
    expect(io.print).not.toHaveBeenCalled();
  });
  it("resumes a pre-migration paid order with its original price", async()=>{
    const job=await getJob();
    const selection={frame:"oak",pack:"single",digitalBump:false} as const;
    job.checkout={...job.checkout!,sessionId:a,selection,amountCents:9400};
    job.paidAt=new Date(paidAt*1000).toISOString();
    job.paidSessions=[{sessionId:a,selection,amountCents:9400,paidAt:job.paidAt}];
    job.shipping={name:"Test QA",email:"qa@example.com",street1:"100 Main St",city:"Miami",state:"FL",zipcode:"33101",country:"US"};
    await writeJob(job);
    expect((await pay(a,9400)).status).toBe(200);
    expect((await work("prepare")).status).toBe(200);
    expect((await work("artelo")).status).toBe(200);
    expect(io.print.mock.calls[0][0].total).toBe(94);
  });
  it("preserves B's older price after A was paid first",async()=>{
    const job=await getJob();
    job.checkout={...job.checkout!,sessionId:b,amountCents:9400};
    job.previousQuotes=[{sessionId:a,amountCents:9400,selection:{frame:"oak",pack:"single",digitalBump:false}}];
    await writeJob(job);
    expect((await pay(a,9400)).status).toBe(200);
    expect((await pay(b,9400)).status).toBe(200);
    expect((await getJob()).paidSessions?.[1]).toMatchObject({sessionId:b,amountCents:9400,needsReview:true});
    expect(io.publish).toHaveBeenCalledOnce();
  });
  it.each([
    [11400,912,0,12312], [9900,792,795,11487], [16400,1312,795,18507], [2900,232,0,3132],
  ])("separates %i cents of merchandise from tax and shipping through replay and print", async (subtotal, tax, shipping, total) => {
    const extra = {amount_subtotal:subtotal, amount_total:total,
      total_details:{amount_tax:tax,amount_shipping:shipping,amount_discount:0}};
    for (let n=0;n<2;n++) {
      expect((await pay(a,subtotal,paidAt+n,"paid","checkout.session.completed","usd",extra)).status).toBe(200);
      expect((await work("prepare")).status).toBe(200);
      if(subtotal!==2900) expect((await work("artelo")).status).toBe(200);
    }
    const job=await getJob();
    expect(job.paidSessions).toHaveLength(1);
    expect(job.paidSessions![0]).toMatchObject({amountCents:total,amounts:{subtotalCents:subtotal,taxCents:tax,shippingCents:shipping}});
    expect(io.confirm).toHaveBeenCalledOnce();
    expect(io.print).toHaveBeenCalledTimes(subtotal===2900 ? 0 : 1);
    if(subtotal!==2900) expect(io.print.mock.calls[0][0].total).toBe(subtotal/100);
  });
  it.each([true,false])("keeps the original server quote after a price change (active checkout: %s)",async(active)=>{
    const job=await getJob();
    const old = {sessionId:a,amountCents:9400,selection:{frame:"oak",pack:"single",digitalBump:false} as const};
    if(active) job.checkout={...job.checkout!,...old};
    else job.previousQuotes=[old];
    await writeJob(job);
    const extra = {amount_subtotal:9400,metadata:{preview_id:previewId,frame:"oak",pack:"single",digital_bump:"false",order_total_cents:"9400"}};
    await pay(a,9400,paidAt,"paid","checkout.session.completed","usd",extra);
    await work("prepare");await work("artelo");
    expect(io.print).toHaveBeenCalledOnce();
    expect(io.print.mock.calls[0][0]).toMatchObject({total:94,items:[{unitPrice:94,quantity:1}]});
    expect((await getJob()).checkout?.amountCents).toBe(9400);
  });
  it.each([
    {amount_subtotal:9900,amount_total:9901},
    {amount_subtotal:9800,amount_total:9900,total_details:{amount_tax:100,amount_shipping:0,amount_discount:0}},
    {amount_total:10000,total_details:{amount_tax:100,amount_shipping:0,amount_discount:0}},
    {amount_subtotal:9900,total_details:{amount_tax:100,amount_shipping:-100,amount_discount:0}},
    {amount_subtotal:9900,total_details:{amount_tax:0,amount_shipping:0,amount_discount:1}},
    {amount_total:null}, {amount_total:9900.1}, {metadata:{}}, {collected_information:{}},
    {client_reference_id:"unknown"}, {metadata:{preview_id:"ff".repeat(16)}},
    {metadata:{preview_id:previewId,frame:"oak",pack:"single",digital_bump:"false",order_total_cents:"9901"}},
  ])("preserves a minimal review record, never a printable order, for %j",async(extra)=>{
    for(let i=0;i<2;i++) expect((await pay(a,9900,paidAt+i,"paid","checkout.session.completed","usd",extra)).status).toBe(400);
    expect(await redis.smembers("payment-holds")).toEqual([a]);
    expect(JSON.stringify(await redis.get("payment-hold:"+a))).not.toMatch(/Main St|qa@example|shipping_details/);
    expect(await ledger(a)).toBeNull();
    expect((await getJob()).paidAt).toBeUndefined();
    expect(io.publish).not.toHaveBeenCalled();
  });
  it("stops a late duplicate after the original payment is cancelled",async()=>{
    await pay(a);
    await writeJob({...await getJob(), cancelledAt:new Date().toISOString(),fulfillmentStatus:"cancelled"});
    await pay(b); await pay(b); await pay(a);
    await work("prepare"); await work("artelo");
    expect(io.publish).toHaveBeenCalledOnce();
    expect(io.confirm).not.toHaveBeenCalled();
    expect(io.scale).not.toHaveBeenCalled();
    expect(io.print).not.toHaveBeenCalled();
  });
  it.each([[a,b],[b,a],[a,a]])("serializes concurrent checkouts %s + %s",async (first,second)=>{
    await Promise.all([pay(first),pay(second)]);
    const job = await getJob();
    expect(job.paidSessions?.length).toBe(new Set([first,second]).size);
    const owner=job.checkout!.sessionId;
    expect(io.publish.mock.calls.every(([msg])=>msg.body.checkoutSessionId===owner)).toBe(true);
    await work("prepare",owner); await work("artelo",owner);
    expect(io.print).toHaveBeenCalledOnce();
  });
});
