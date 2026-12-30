import type { RedisLike } from "./redis";
import { withRedisLock } from "./redis";

/** Written by the Stripe webhook before it answers 200. Every later step reads this record. */
export type PaidOrder = {
  orderId: string; checkoutSessionId: string; previewId: string; paidAtUnix: number;
  steps: Partial<Record<StepName, { doneAt: string; result?: unknown }>>;
  topazProcessId?: string;
  /** Set when the customer cancels within the 1-hour window, before Artelo submission. */
  cancelledAt?: string;
  /** Stripe refund id, set once when the cancellation refund succeeds. */
  refundId?: string;
  /** Stripe payment intent id, used for cancellation refunds. */
  paymentIntentId?: string | null;
};
export const STEPS = ["purchase_event", "gift_pdf", "upscale", "artelo"] as const;
export type StepName = (typeof STEPS)[number];
export type StepRunner = (order: PaidOrder, save: (patch: Partial<PaidOrder>) => Promise<void>) => Promise<unknown>;

const key = (id: string) => `order:${id}`;

/** First delivery wins. Returns false for a duplicate webhook. No TTL: a paid order must not expire. */
export async function recordPaidOrder(redis: RedisLike, order: Omit<PaidOrder, "steps">): Promise<boolean> {
  return Boolean(await redis.set(key(order.checkoutSessionId), { ...order, steps: {} }, { nx: true }));
}

/**
 * Cancels a paid order before Artelo submission. Acquires the same cross-instance
 * lock runFulfillment uses, so it cannot race a checkpoint write. Idempotent: if the
 * order is already cancelled it returns true without issuing a second refund. Returns
 * false when the order is unknown or was already submitted to Artelo.
 */
export async function cancelPaidOrder(
  redis: RedisLike,
  checkoutSessionId: string,
  refund?: (order: PaidOrder) => Promise<string | undefined>,
  cancelledAt = new Date().toISOString(),
): Promise<boolean> {
  return withRedisLock(redis, key(checkoutSessionId), 30, async () => {
    const order = await redis.get<PaidOrder>(key(checkoutSessionId));
    if (!order) return false;
    if (order.steps.artelo) return false; // already sent to Artelo, too late to cancel
    if (order.cancelledAt) return true; // already cancelled: never refund twice
    order.cancelledAt = cancelledAt;
    if (refund) order.refundId = (await refund(order)) ?? order.refundId;
    await redis.set(key(checkoutSessionId), order);
    return true;
  });
}

export type FulfillmentPhase = "prepare" | "artelo";

/**
 * Runs the remaining steps in order and checkpoints each one. A failure throws, and QStash calls again later.
 * purchase_event comes first: the sale is a fact even if Topaz or Artelo is down.
 *
 * The default runs all four steps. `phase: "prepare"` runs purchase_event → gift_pdf → upscale
 * (the 1-hour cancellation window then passes), and `phase: "artelo"` re-reads the order under
 * a fresh lock and only submits to Artelo if the order was not cancelled.
 */
export async function runFulfillment(
  redis: RedisLike,
  checkoutSessionId: string,
  runners: Record<StepName, StepRunner>,
  options: { phase?: FulfillmentPhase } = {},
): Promise<PaidOrder> {
  return withRedisLock(redis, key(checkoutSessionId), 330, async () => {
    const order = await redis.get<PaidOrder>(key(checkoutSessionId));
    if (!order) throw new Error("ORDER_NOT_FOUND");
    if (order.checkoutSessionId !== checkoutSessionId) throw new Error("ORDER_SESSION_MISMATCH");
    if (order.cancelledAt) return order;
    if (options.phase !== undefined && options.phase !== "prepare" && options.phase !== "artelo") throw new Error("INVALID_PHASE");
    if (options.phase === "artelo" && !order.steps.upscale) throw new Error("ORDER_NOT_PREPARED");
    const steps: readonly StepName[] =
      options.phase === "prepare" ? ["purchase_event", "gift_pdf", "upscale"] : options.phase === "artelo" ? ["artelo"] : STEPS;
    const persist = async () => { await redis.set(key(checkoutSessionId), order); };
    const errors: string[] = [];
    for (const step of steps) {
      if (order.steps[step]) continue;
      if (step === "artelo" && !order.steps.upscale) continue;
      if (step === "artelo" && order.cancelledAt) continue; // cancelled: never submit to Artelo
      try {
        const result = await runners[step](order, async (patch) => { Object.assign(order, patch); await persist(); });
        order.steps[step] = { doneAt: new Date().toISOString(), ...(result === undefined ? {} : { result }) };
        await persist();
      } catch (e) {
        errors.push(`${step}:${e instanceof Error ? e.message : "unknown"}`);
      }
    }
    if (errors.length) throw new Error(`FULFILLMENT_INCOMPLETE ${errors.join(" | ")}`);
    return order;
  });
}
