import { describe, expect, it } from "vitest";
import {
  AD_CAP_AFTER_CREDIT_SEK,
  AD_CAP_BEFORE_CREDIT_SEK,
  adCapOre,
  adSpendRoomOre,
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
});

describe("Jan 22 gate", () => {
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
