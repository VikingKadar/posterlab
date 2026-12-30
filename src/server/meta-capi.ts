import { createHash } from "node:crypto";
import { analyticsUrl } from "@/lib/analytics-url";

export type MatchContext = { ip?: string; userAgent?: string; fbp?: string; fbc?: string; visitorId?: string; sourceUrl?: string };
export type Buyer = {
  email?: string | null; phone?: string | null; name?: string | null;
  city?: string | null; state?: string | null; postalCode?: string | null; country?: string | null;
};

const sha256 = (v: string) => createHash("sha256").update(v, "utf8").digest("hex");
const hashed = (v: string | undefined) => (v ? [sha256(v)] : undefined);
const letters = (v?: string | null) => v?.normalize("NFC").toLowerCase().replace(/[^\p{L}\p{M}]/gu, "") || undefined;

export function normalizePhone(v?: string | null): string | undefined {
  const digits = v?.replace(/\D/g, "").replace(/^0+/, "");
  if (!digits) return undefined;
  return digits.length === 10 ? `1${digits}` : digits; // US-only shop
}

/** fbclid is case sensitive and must not be truncated. creationTime is milliseconds. */
export function buildFbc(fbclid: string | undefined, seenAtMs: number): string | undefined {
  return fbclid ? `fb.1.${Math.floor(seenAtMs)}.${fbclid}` : undefined;
}

export function buildUserData(buyer: Buyer, ctx: MatchContext): Record<string, unknown> {
  const parts = buyer.name?.trim().split(/\s+/) ?? [];
  const data: Record<string, unknown> = {
    em: hashed(buyer.email?.trim().toLowerCase() || undefined),
    ph: hashed(normalizePhone(buyer.phone)),
    fn: hashed(letters(parts[0])),
    ln: hashed(parts.length > 1 ? letters(parts.at(-1)) : undefined),
    ct: hashed(letters(buyer.city)),
    st: hashed(letters(buyer.state)),
    zp: hashed(buyer.postalCode?.replace(/\D/g, "").slice(0, 5) || undefined),
    country: hashed(letters(buyer.country)),
    external_id: hashed(ctx.visitorId),
    client_ip_address: ctx.ip,
    client_user_agent: ctx.userAgent,
    fbp: ctx.fbp,
    fbc: ctx.fbc,
  };
  return Object.fromEntries(Object.entries(data).filter(([, v]) => v !== undefined));
}

/** Same value on every webhook retry and in the browser on the success page. */
export const purchaseEventId = (checkoutSessionId: string) => "purchase_" + sha256("posterlab:purchase:" + checkoutSessionId);

export function buildPurchase(input: {
  checkoutSessionId: string; paidAtUnix: number; orderId: string; valueUsd: number;
  contentIds: string[]; quantity: number; buyer: Buyer; ctx: MatchContext;
}) {
  if (!input.ctx.userAgent) throw new Error("client_user_agent is required for website events");
  return {
    event_name: "Purchase",
    event_time: input.paidAtUnix,
    event_id: purchaseEventId(input.checkoutSessionId),
    action_source: "website" as const,
    event_source_url: stripQuery(input.ctx.sourceUrl ?? ""),
    user_data: buildUserData(input.buyer, input.ctx),
    custom_data: {
      currency: "USD", value: input.valueUsd, order_id: input.orderId,
      content_type: "product", content_ids: input.contentIds, num_items: input.quantity,
    },
  };
}

/** Never send ?session_id= or other tokens to Meta. */
export function stripQuery(url: string): string {
  return analyticsUrl(url) ?? "";
}

/** Throws on failure so the queue retries. Never record "sent" before events_received is confirmed. */
export async function sendToMeta(event: object, cfg: { pixelId: string; token: string; version: string; testCode?: string }, fetchImpl: typeof fetch = fetch): Promise<void> {
  const res = await fetchImpl(`https://graph.facebook.com/${cfg.version}/${cfg.pixelId}/events`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${cfg.token}` },
    body: JSON.stringify({ data: [event], ...(cfg.testCode ? { test_event_code: cfg.testCode } : {}) }),
    signal: AbortSignal.timeout(10_000),
  });
  const body = (await res.json().catch(() => ({}))) as { events_received?: number };
  if (!res.ok || body.events_received !== 1) throw new Error(`META_CAPI_FAILED:${res.status}`);
}
