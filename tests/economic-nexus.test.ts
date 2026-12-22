import { describe, expect, it } from "vitest";
import { computeNexusLevel, evaluateNexus, type NexusRule } from "@/server/economic-nexus";

const cents = (usd: number): number => Math.round(usd * 100);

const FL: NexusRule = { jurisdiction: "FL", ruleVersion: "2026-12-22", thresholdCents: cents(100_000) };
const KY: NexusRule = { jurisdiction: "KY", ruleVersion: "2026-12-22", thresholdCents: cents(100_000) };
const CA: NexusRule = { jurisdiction: "CA", ruleVersion: "2026-12-22", thresholdCents: cents(500_000) };
const NY: NexusRule = {
  jurisdiction: "NY",
  ruleVersion: "2026-12-22",
  thresholdCents: cents(500_000),
  thresholdCount: 101,
  operator: "AND",
};

describe("economic nexus early warning", () => {
  it("fires WATCH75 only at or above 75% of the revenue threshold", () => {
    expect(computeNexusLevel(FL, { jurisdiction: "FL", ruleVersion: "2026-12-22", observedCents: cents(74_999.99) })).toBe("OK");
    expect(computeNexusLevel(FL, { jurisdiction: "FL", ruleVersion: "2026-12-22", observedCents: cents(75_000) })).toBe("WATCH75");
    expect(computeNexusLevel(FL, { jurisdiction: "FL", ruleVersion: "2026-12-22", observedCents: cents(100_000) })).toBe("THRESHOLD_REVIEW");
  });

  it("does not treat a KY count as a warning (no 200-count limb)", () => {
    expect(computeNexusLevel(KY, { jurisdiction: "KY", ruleVersion: "2026-12-22", observedCents: cents(20_000), observedCount: 200 })).toBe("OK");
  });

  it("applies AND semantics for NY: 100 transactions is not a crossing, 101 is", () => {
    expect(computeNexusLevel(NY, { jurisdiction: "NY", ruleVersion: "2026-12-22", observedCents: cents(500_001), observedCount: 100 })).toBe("WATCH75");
    expect(computeNexusLevel(NY, { jurisdiction: "NY", ruleVersion: "2026-12-22", observedCents: cents(500_001), observedCount: 101 })).toBe("THRESHOLD_REVIEW");
  });

  it("returns DATA_GAP for missing revenue instead of a green zero", () => {
    expect(computeNexusLevel(FL, { jurisdiction: "FL", ruleVersion: "2026-12-22" })).toBe("DATA_GAP");
  });

  it("alerts at 75% of a 200-transaction threshold (150)", () => {
    const rule: NexusRule = { jurisdiction: "TX", ruleVersion: "2026-12-22", thresholdCents: cents(500_000), thresholdCount: 200 };
    expect(computeNexusLevel(rule, { jurisdiction: "TX", ruleVersion: "2026-12-22", observedCents: 0, observedCount: 149 })).toBe("OK");
    expect(computeNexusLevel(rule, { jurisdiction: "TX", ruleVersion: "2026-12-22", observedCents: 0, observedCount: 150 })).toBe("WATCH75");
  });

  it("deduplicates alerts per jurisdiction, rule version, dimension and level", () => {
    const alerts = evaluateNexus(
      [FL],
      { FL: { observedCents: cents(90_000) } },
    );
    expect(alerts).toEqual([
      { jurisdiction: "FL", ruleVersion: "2026-12-22", dimension: "revenue", level: "WATCH75", observed: cents(90_000), threshold: cents(100_000) },
    ]);
  });
});
