import { createHash, randomUUID } from "node:crypto";
import { getRedis } from "@/lib/redis";
import { UUID_PATTERN } from "@/lib/tracking-events";

export const CHOICE_COOKIE = "pl_choices";
export const TTL = 60 * 60 * 24 * 90;
const VERSION = 1;
export const DECLINED = "off-v1";
export type Purposes = { analytics: boolean; ads: boolean };
type Receipt = {
  version: number;
  decidedAt: number;
  statisticsId?: string;
  advertisingId?: string;
};

// Local fixtures only. Production requires shared Redis to honor withdrawals across workers.
const scope = globalThis as typeof globalThis & { plChoices?: Map<string, Receipt> };
function local() {
  const demo = process.env.POSTERLAB_PRIVACY_DEMO === "1" && !process.env.VERCEL &&
    !process.env.STRIPE_SECRET_KEY && process.env.OPTIONAL_MEASUREMENT_ENABLED !== "true";
  if (process.env.NODE_ENV === "production" && !demo) throw new Error("Shared privacy store required");
  return scope.plChoices ??= new Map();
}

function slot(ref: string) { return "privacy:v1:" + ref; }

async function read(ref: string) {
  const redis = getRedis();
  const receipt = redis ? await redis.get<Receipt>(slot(ref)) : local().get(ref);
  if (!receipt || receipt.version !== VERSION || !Number.isSafeInteger(receipt.decidedAt) ||
      receipt.decidedAt > Date.now() || Date.now() >= receipt.decidedAt + TTL * 1000) return null;
  return receipt;
}

function reference(token: string) {
  return createHash("sha256").update(token).digest("hex");
}

export function cookieValue(headers: Headers): string {
  const parts = (headers.get("cookie") ?? "").split(";").map(item => item.trim())
    .filter(item => item.startsWith(CHOICE_COOKIE + "="));
  return parts.length === 1 ? parts[0].slice(CHOICE_COOKIE.length + 1) : "";
}

export function globalOptOut(headers: Headers) {
  return headers.get("sec-gpc") === "1" || headers.get("x-pl-gpc") === "1";
}

export async function saveChoice(previous: string, choices: Purposes): Promise<string> {
  const redis = getRedis();
  // Revoking invalidates every queued use of this receipt. Re-acceptance creates a
  // new grant. No cookie credential or internal commerce id leaves this boundary.
  if (UUID_PATTERN.test(previous)) {
    const ref = reference(previous);
    if (redis) await redis.del(slot(ref));
    else local().delete(ref);
  }
  if (!choices.analytics && !choices.ads) return DECLINED;
  const token = randomUUID();
  const receipt: Receipt = {
    version: VERSION, decidedAt: Date.now(),
    ...(choices.analytics ? { statisticsId: randomUUID() } : {}),
    ...(choices.ads ? { advertisingId: randomUUID() } : {}),
  };
  const ref = reference(token);
  if (redis) {
    if (await redis.set(slot(ref), receipt, { ex: TTL }) !== "OK") throw new Error("Choice not persisted");
  } else {
    const memory = local();
    for (const [k,v] of memory) if (v.decidedAt + TTL * 1000 <= Date.now()) memory.delete(k);
    memory.set(ref, receipt);
  }
  return token;
}

// Never rewrite a deleted receipt when a GPC request races with withdrawal.
export async function honorGpc(token: string) {
  if (!UUID_PATTERN.test(token)) return;
  const ref = reference(token);
  const redis = getRedis();
  if (redis) {
    await redis.set(slot(ref) + ":noads", "1", { ex: TTL, nx: true });
  } else {
    const receipt = local().get(ref);
    if (receipt) delete receipt.advertisingId;
  }
}

export async function resolveGrant(ref?: string) {
  if (!ref || !/^[0-9a-f]{64}$/.test(ref)) return null;
  try {
    const receipt = await read(ref);
    if (!receipt) return null;
    const redis = getRedis();
    const analytics = receipt.statisticsId && UUID_PATTERN.test(receipt.statisticsId) ? receipt.statisticsId : undefined;
    const ads = receipt.advertisingId && UUID_PATTERN.test(receipt.advertisingId) &&
      !(redis && await redis.get(slot(ref) + ":noads")) ? receipt.advertisingId : undefined;
    return { ref, analytics, ads };
  } catch {
    // A missing or unavailable grant can never authorize a send or block a purchase.
    return null;
  }
}

export async function requestGrant(headers: Headers) {
  const token = cookieValue(headers);
  if (!UUID_PATTERN.test(token)) return null;
  if (globalOptOut(headers)) {
    try { await honorGpc(token); } catch { return null; }
  }
  return resolveGrant(reference(token));
}

export function sameOrigin(request: Request) {
  const origin = request.headers.get("origin");
  const site = request.headers.get("sec-fetch-site");
  if (!origin || (site && site !== "same-origin")) return false;
  const url = new URL(request.url);
  // Next normalizes loopback addresses to localhost. Preserve the actual Host
  // (including the port) for the comparison, never trust an arbitrary proxy host.
  const host = request.headers.get("host");
  if (host && ["127.0.0.1", "localhost"].includes(url.hostname) &&
      /^(localhost|127\.0\.0\.1)(:\d+)?$/.test(host)) {
    return origin === url.protocol + "//" + host;
  }
  const configured = process.env.NEXT_PUBLIC_APP_URL?.trim();
  return origin === (configured ? new URL(configured).origin : url.origin);
}
