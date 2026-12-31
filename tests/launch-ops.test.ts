import { describe, expect, it } from "vitest";
import {
  AD_CAP_AFTER_CREDIT_SEK,
  AD_CAP_BEFORE_CREDIT_SEK,
  adCapOre,
  adSpendRoomOre,
  type AuthorizationInput,
  jan22Gate,
  newAuthorizationOre,
  toOre,
} from "@/server/launch-ops";

describe("capital controls (integer öre)", () => {
  it("keeps the cap at 23,000 kr until a settled live Stripe bank credit, then 33,000 kr", () => {
    expect(adCapOre(false)).toBe(toOre(AD_CAP_BEFORE_CREDIT_SEK));
    expect(adCapOre(true)).toBe(toOre(AD_CAP_AFTER_CREDIT_SEK));
  });

  it("with 22,600 kr delivered and 300 kr outstanding, allows at most 100 kr more, or 10,100 kr after reconciliation", () => {
    const delivered = toOre(22_600);
    const outstanding = toOre(300);
    expect(adSpendRoomOre({ cumulativeDeliveredAdsOre: delivered, outstandingAdCommitmentsOre: outstanding, firstLiveBankCreditReconciled: false })).toBe(toOre(100));
    expect(adSpendRoomOre({ cumulativeDeliveredAdsOre: delivered, outstandingAdCommitmentsOre: outstanding, firstLiveBankCreditReconciled: true })).toBe(toOre(10_100));
  });

  it("new authorization is the minimum of ad room, cash room, period allowance and owner approval", () => {
    const room = newAuthorizationOre({
      cumulativeDeliveredAdsOre: 0,
      outstandingAdCommitmentsOre: 0,
      firstLiveBankCreditReconciled: false,
      liquidBankFundsOre: toOre(20_000),
      unpaidAdsOre: 0,
      unpaidStartupOre: 0,
      otherDueCostsOre: 0,
      uncoveredFulfillmentOre: 0,
      uncommittedPeriodAllowanceOre: toOre(5_000),
      ownerApprovedRoomOre: toOre(8_000),
    });
    // cash room = 20,000 - max(10,000 buffer, 0) = 10,000; min(23,000, 10,000, 5,000, 8,000) = 5,000.
    expect(room).toBe(toOre(5_000));
  });

  it("reserves the protected liquidity buffer before authorizing further ads", () => {
    const room = newAuthorizationOre({
      cumulativeDeliveredAdsOre: 0,
      outstandingAdCommitmentsOre: 0,
      firstLiveBankCreditReconciled: false,
      liquidBankFundsOre: toOre(9_000),
      unpaidAdsOre: 0,
      unpaidStartupOre: 0,
      otherDueCostsOre: 0,
      uncoveredFulfillmentOre: 0,
      uncommittedPeriodAllowanceOre: toOre(23_000),
      ownerApprovedRoomOre: toOre(23_000),
    });
    expect(room).toBe(0);
  });

  const budget: AuthorizationInput = {
    cumulativeDeliveredAdsOre: toOre(22_600),
    outstandingAdCommitmentsOre: toOre(300),
    firstLiveBankCreditReconciled: false,
    liquidBankFundsOre: toOre(50_000),
    unpaidAdsOre: toOre(300),
    unpaidStartupOre: 0,
    otherDueCostsOre: 0,
    uncoveredFulfillmentOre: 0,
    uncommittedPeriodAllowanceOre: toOre(15_000),
    ownerApprovedRoomOre: toOre(15_000),
  };

  it.each([undefined, null, "false", "true", 1])("rejects malformed bank status %s", (status) => {
    // Simulate untyped input from an imported reconciliation report.
    const firstLiveBankCreditReconciled = status as unknown as boolean;
    expect(adCapOre(firstLiveBankCreditReconciled)).toBe(toOre(23_000));
    expect(newAuthorizationOre({ ...budget, firstLiveBankCreditReconciled })).toBe(0);
  });

  it.each([
    ["cumulativeDeliveredAdsOre", -1],
    ["outstandingAdCommitmentsOre", undefined],
    ["liquidBankFundsOre", Infinity],
    ["unpaidAdsOre", -1],
    ["unpaidStartupOre", null],
    ["otherDueCostsOre", "0"],
    ["uncoveredFulfillmentOre", NaN],
    ["uncommittedPeriodAllowanceOre", 0.5],
    ["ownerApprovedRoomOre", Number.MAX_SAFE_INTEGER + 1],
  ] as const)("authorizes zero for invalid %s", (field, value) => {
    const input = { ...budget, [field]: value };
    expect(newAuthorizationOre(input)).toBe(0);
    if (field === "cumulativeDeliveredAdsOre" || field === "outstandingAdCommitmentsOre") {
      expect(adSpendRoomOre(input)).toBe(0);
    }
  });

  it("reinstates the lower cap after lost reconciliation and protects outstanding print costs", () => {
    const reconciled = { ...budget, firstLiveBankCreditReconciled: true };
    expect(newAuthorizationOre(budget)).toBe(toOre(100));
    expect(newAuthorizationOre(reconciled)).toBe(toOre(10_100));
    expect(newAuthorizationOre({ ...reconciled, uncoveredFulfillmentOre: toOre(49_700) })).toBe(0);
    expect(newAuthorizationOre({ ...budget, cumulativeDeliveredAdsOre: toOre(23_001) })).toBe(0);
  });
});

describe("Jan 22 gate", () => {
  const eligible = { n: 25, physicalCpaUsd: 34.99, netPerClickUsd: 0.75, settledStripeCash: true };

  it.each([
    [0, "STOP"], [9, "STOP"], [10, "HOLD"], [24, "HOLD"], [25, "SCALE"], [40, "SCALE"],
  ] as const)("applies the paid physical order threshold at %i with valid evidence", (n, decision) => {
    expect(jan22Gate({ ...eligible, n }).decision).toBe(decision);
  });

  it("does not grant scale eligibility on the order count alone", () => {
    expect(jan22Gate({ n: 25 })).toEqual({ decision: "HOLD", reason: "invalid_cpa" });
  });

  it.each([
    ["n", undefined, "invalid_order_count"],
    ["n", 25.5, "invalid_order_count"],
    ["n", -1, "invalid_order_count"],
    ["n", NaN, "invalid_order_count"],
    ["n", Infinity, "invalid_order_count"],
    ["n", Number.MAX_SAFE_INTEGER + 1, "invalid_order_count"],
    ["n", "25", "invalid_order_count"],
    ["physicalCpaUsd", undefined, "invalid_cpa"],
    ["physicalCpaUsd", null, "invalid_cpa"],
    ["physicalCpaUsd", NaN, "invalid_cpa"],
    ["physicalCpaUsd", -Infinity, "invalid_cpa"],
    ["physicalCpaUsd", -1, "invalid_cpa"],
    ["physicalCpaUsd", 0, "invalid_cpa"],
    ["physicalCpaUsd", "34", "invalid_cpa"],
    ["physicalCpaUsd", 35, "cpa_too_high"],
    ["netPerClickUsd", undefined, "invalid_contribution_per_click"],
    ["netPerClickUsd", null, "invalid_contribution_per_click"],
    ["netPerClickUsd", NaN, "invalid_contribution_per_click"],
    ["netPerClickUsd", Infinity, "invalid_contribution_per_click"],
    ["netPerClickUsd", "1", "invalid_contribution_per_click"],
    ["netPerClickUsd", 0.74999, "contribution_per_click_too_low"],
    ["settledStripeCash", undefined, "cash_not_settled"],
    ["settledStripeCash", null, "cash_not_settled"],
    ["settledStripeCash", "true", "cash_not_settled"],
    ["settledStripeCash", 1, "cash_not_settled"],
    ["settledStripeCash", false, "cash_not_settled"],
  ] as const)("holds when %s is %s", (field, value, reason) => {
    expect(jan22Gate({ ...eligible, [field]: value })).toEqual({ decision: "HOLD", reason });
  });

  it("maps the frozen N decision table", () => {
    expect(jan22Gate({ n: 0 }).decision).toBe("STOP");
    expect(jan22Gate({ n: 9 }).decision).toBe("STOP");
    expect(jan22Gate({ n: 10 }).decision).toBe("HOLD");
    expect(jan22Gate({ n: 24 }).decision).toBe("HOLD");
    expect(jan22Gate({ n: 25, physicalCpaUsd: 30, netPerClickUsd: 1, settledStripeCash: true }).decision).toBe("SCALE");
  });

  it("holds even at 25+ when the economic gates fail", () => {
    expect(jan22Gate({ n: 40, physicalCpaUsd: 40, netPerClickUsd: 1, settledStripeCash: true }).decision).toBe("HOLD");
    expect(jan22Gate({ n: 40, physicalCpaUsd: 30, netPerClickUsd: 0.5, settledStripeCash: true }).decision).toBe("HOLD");
    expect(jan22Gate({ n: 40, physicalCpaUsd: 30, netPerClickUsd: 1, settledStripeCash: false }).decision).toBe("HOLD");
  });
});
