/**
 * Launch operations guardrails (v2.4). All money is tracked in integer öre
 * (SEK × 100) so no float drift can ever push a limit.
 *
 * The cumulative Meta ad cap stays at 23,000 kr until a genuine live Stripe
 * sales payout has settled as spendable credit in the AB bank account. After
 * reconciliation the ceiling rises to 33,000 kr (never by more than 10,000 kr).
 */

const ORE_PER_SEK = 100;

export const STARTUP_SEK = 7_000;
export const AD_CAP_BEFORE_CREDIT_SEK = 23_000;
export const AD_CAP_AFTER_CREDIT_SEK = 33_000;
export const LIQUIDITY_BUFFER_SEK = 10_000;

export const toOre = (sek: number): number => Math.round(sek * ORE_PER_SEK);

function validOre(value: number): boolean {
  return Number.isSafeInteger(value) && value >= 0;
}

export function adCapOre(firstLiveBankCreditReconciled: boolean): number {
  return toOre(firstLiveBankCreditReconciled === true ? AD_CAP_AFTER_CREDIT_SEK : AD_CAP_BEFORE_CREDIT_SEK);
}

export type AdSpendState = {
  /** Delivered + reconciled ad spend, in öre. */
  cumulativeDeliveredAdsOre: number;
  /** Authorized but not yet delivered commitments, in öre. */
  outstandingAdCommitmentsOre: number;
  firstLiveBankCreditReconciled: boolean;
};

/** Remaining headroom under the Meta ad cap, in öre, never negative. */
export function adSpendRoomOre(state: AdSpendState): number {
  if (
    !state ||
    typeof state.firstLiveBankCreditReconciled !== "boolean" ||
    !validOre(state.cumulativeDeliveredAdsOre) ||
    !validOre(state.outstandingAdCommitmentsOre)
  ) return 0;
  const cap = adCapOre(state.firstLiveBankCreditReconciled);
  return Math.max(0, cap - state.cumulativeDeliveredAdsOre - state.outstandingAdCommitmentsOre);
}

export type CashState = {
  /** Liquid bank funds, in öre. */
  liquidBankFundsOre: number;
  /** Incurred but not yet billed ads, in öre. */
  unpaidAdsOre: number;
  /** Incurred but not yet paid startup costs, in öre. */
  unpaidStartupOre: number;
  /** Any other due costs, in öre. */
  otherDueCostsOre: number;
  /** Fulfillment obligation not yet covered by the next confirmed credit, in öre. */
  uncoveredFulfillmentOre: number;
};

export type AuthorizationInput = AdSpendState & CashState & {
  /** The uncommitted allowance for this period, in öre. */
  uncommittedPeriodAllowanceOre: number;
  /** What the owner explicitly approved, in öre. */
  ownerApprovedRoomOre: number;
};

/**
 * New authorization is the minimum of the ad-cap room, the cash room (after the
 * protected liquidity buffer and uncovered fulfillment), the period allowance
 * and the owner's explicit approval. All arithmetic is integer öre.
 */
export function newAuthorizationOre(input: AuthorizationInput): number {
  const room = adSpendRoomOre(input);
  if (room === 0) return 0;
  // Missing obligations must never behave like zero costs or increase headroom.
  if (![
    input.liquidBankFundsOre,
    input.unpaidAdsOre,
    input.unpaidStartupOre,
    input.otherDueCostsOre,
    input.uncoveredFulfillmentOre,
    input.uncommittedPeriodAllowanceOre,
    input.ownerApprovedRoomOre,
  ].every(validOre)) return 0;
  const available =
    input.liquidBankFundsOre - input.unpaidAdsOre - input.unpaidStartupOre - input.otherDueCostsOre;
  const protectedReserve = Math.max(toOre(LIQUIDITY_BUFFER_SEK), input.uncoveredFulfillmentOre);
  const cashRoom = Math.max(0, available - protectedReserve);
  return Math.max(0, Math.min(room, cashRoom, input.uncommittedPeriodAllowanceOre, input.ownerApprovedRoomOre));
}

export type Jan22Decision = "STOP" | "HOLD" | "SCALE";

/**
 * Jan 22 gate, applied against N distinct real paid physical first orders from
 * the frozen deterministic pilot cohort. STOP and cash blocks always take
 * priority over a nominal SCALE eligibility. SCALE alone never authorizes spend.
 */
export function jan22Gate(input: {
  n: number;
  physicalCpaUsd?: number;
  netPerClickUsd?: number;
  settledStripeCash?: boolean;
}): { decision: Jan22Decision; reason?: string } {
  if (!input || !Number.isSafeInteger(input.n) || input.n < 0) {
    return { decision: "HOLD", reason: "invalid_order_count" };
  }
  const { n, physicalCpaUsd, netPerClickUsd, settledStripeCash } = input;
  if (n <= 9) return { decision: "STOP", reason: "below_pilot_threshold" };
  if (n <= 24) return { decision: "HOLD", reason: "pilot_inconclusive" };
  // This is a paid pilot. Zero CPA needs reconciliation before scaling.
  if (physicalCpaUsd === undefined || !Number.isFinite(physicalCpaUsd) || physicalCpaUsd <= 0) {
    return { decision: "HOLD", reason: "invalid_cpa" };
  }
  if (physicalCpaUsd >= 35) {
    return { decision: "HOLD", reason: "cpa_too_high" };
  }
  if (netPerClickUsd === undefined || !Number.isFinite(netPerClickUsd)) {
    return { decision: "HOLD", reason: "invalid_contribution_per_click" };
  }
  if (netPerClickUsd < 0.75) {
    return { decision: "HOLD", reason: "contribution_per_click_too_low" };
  }
  if (settledStripeCash !== true) {
    return { decision: "HOLD", reason: "cash_not_settled" };
  }
  return { decision: "SCALE" };
}
