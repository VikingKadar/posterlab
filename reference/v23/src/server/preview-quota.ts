import type { RedisLike } from "./redis";

const DAY = 86_400;
const RESERVE = `
local s = tonumber(redis.call("get", KEYS[1]) or "0")
local i = tonumber(redis.call("get", KEYS[2]) or "0")
local b = tonumber(redis.call("get", KEYS[3]) or "0")
if s >= tonumber(ARGV[1]) then return "SESSION" end
if i >= tonumber(ARGV[2]) then return "NETWORK" end
if b + tonumber(ARGV[4]) > tonumber(ARGV[3]) then return "BUDGET" end
redis.call("incr", KEYS[1]); redis.call("expire", KEYS[1], ARGV[5])
redis.call("incr", KEYS[2]); redis.call("expire", KEYS[2], ARGV[5])
redis.call("incrby", KEYS[3], ARGV[4]); redis.call("expire", KEYS[3], 172800)
return "OK"`;
const REFUND = `
if redis.call("set", KEYS[3], "1", "NX", "EX", 172800) then
  if tonumber(redis.call("get", KEYS[1]) or "0") > 0 then redis.call("decr", KEYS[1]) end
  if tonumber(redis.call("get", KEYS[2]) or "0") > 0 then redis.call("decr", KEYS[2]) end
  return 1
end
return 0`;

export type QuotaInput = { sessionId: string; ip: string; costMicroUsd: number; now?: Date };
export type QuotaResult = "OK" | "SESSION" | "NETWORK" | "BUDGET";

const keys = (q: QuotaInput) => {
  const day = (q.now ?? new Date()).toISOString().slice(0, 10);
  return { session: `quota:s:${q.sessionId}`, ip: `quota:ip:${day}:${q.ip}`, budget: `ai:microusd:${day}` };
};

/** Checks session, network and daily budget in one atomic step, in micro-USD (no float drift). */
export async function reservePreview(redis: RedisLike, q: QuotaInput, limits = { session: 2, ip: 10, dailyMicroUsd: 25_000_000 }): Promise<QuotaResult> {
  const k = keys(q);
  return (await redis.eval(RESERVE, [k.session, k.ip, k.budget], [limits.session, limits.ip, limits.dailyMicroUsd, q.costMicroUsd, DAY])) as QuotaResult;
}

/**
 * v2.2 P0: a failed generation never costs the visitor a preview. Idempotent per preview id.
 * The budget is NOT refunded: Google may bill a call that timed out on our side.
 */
export async function refundPreview(redis: RedisLike, q: QuotaInput, previewId: string): Promise<boolean> {
  const k = keys(q);
  return Number(await redis.eval(REFUND, [k.session, k.ip, `quota:refunded:${previewId}`], [])) === 1;
}
