import { AppError } from "@/lib/errors";
import { quoteOrder } from "@/lib/product";
import type { CheckoutRecord } from "@/lib/types";

export function mockCheckoutEnabled() {
  return !process.env.STRIPE_SECRET_KEY && process.env.ARTELO_ALLOW_LIVE_ORDERS !== "true" &&
    process.env.ORDER_EMAIL_ENABLED !== "true";
}

/** The version identifies what the buyer saw. It never grants access to the receipt. */
export function assertMockCheckoutVersion(
  checkout: CheckoutRecord | undefined, version: unknown, sessionId?: string,
): asserts checkout is CheckoutRecord {
  if (!checkout || checkout.mode !== "mock" || !checkout.selection ||
      typeof version !== "string" || !version || version !== checkout.eventId ||
      !checkout.sessionId || (sessionId !== undefined && sessionId !== checkout.sessionId) ||
      quoteOrder(checkout.selection).amountCents !== checkout.amountCents) {
    throw new AppError("Your order changed. Review the latest details before placing your test order.", 409);
  }
}
