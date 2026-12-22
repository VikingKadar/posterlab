import { describe, expect, it } from "vitest";
import { computeNexusLevel, evaluateNexus, ruleForState, type NexusRule } from "@/server/economic-nexus";

const cents = (usd: number): number => Math.round(usd * 100);

const FL: NexusRule = { jurisdiction: "FL", ruleVersion: "2026-12-22", thresholdCents: cents(100_000) };
const KY: NexusRule = { jurisdiction: "KY", ruleVersion: "2026-12-22", thresholdCents: cents(100_000) };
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

  it("emits only a revenue alert when revenue hits 75% on a dual-limb state with few orders", () => {
    const alerts = evaluateNexus([NY], { NY: { observedCents: cents(375_000), observedCount: 10 } });
    expect(alerts).toEqual([
      { jurisdiction: "NY", ruleVersion: "2026-12-22", dimension: "revenue", level: "WATCH75", observed: cents(375_000), threshold: cents(500_000) },
    ]);
  });

  it("ships the versioned per-state rule table", () => {
    const ca = ruleForState("CA")!;
    expect(ca.thresholdCents).toBe(cents(500_000));
    expect(ca.thresholdCount).toBeUndefined();

    const ny = ruleForState("NY")!;
    expect(ny.thresholdCount).toBe(101);
    expect(ny.operator).toBe("AND");

    const fl = ruleForState("FL")!;
    expect(fl.thresholdCount).toBeUndefined();
    expect(fl.thresholdCents).toBe(cents(100_000));

    const nj = ruleForState("NJ")!;
    expect(nj.operator).toBe("OR");
    expect(nj.thresholdCount).toBe(200);
  });

  it("a 200-order OR state crosses on transactions alone and warns at 150", () => {
    const nj = ruleForState("NJ")!;
    expect(computeNexusLevel(nj, { jurisdiction: "NJ", ruleVersion: "2026-12-22", observedCents: 0, observedCount: 200 })).toBe("THRESHOLD_REVIEW");
    expect(computeNexusLevel(nj, { jurisdiction: "NJ", ruleVersion: "2026-12-22", observedCents: 0, observedCount: 150 })).toBe("WATCH75");
  });

  it("returns DATA_GAP for an observed state with no verified rule", () => {
    const alerts = evaluateNexus([], { XX: { observedCents: cents(1_000_000) } });
    expect(alerts).toEqual([
      { jurisdiction: "XX", ruleVersion: "unverified", dimension: "revenue", level: "DATA_GAP", observed: null, threshold: 0 },
    ]);
  });
});
