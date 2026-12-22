/**
 * US Economic Nexus early-warning monitor (v2.4). This is a threshold log, not
 * a tax opinion and not a decision to collect tax. All dollar amounts are
 * integer cents; the 75% early warning uses exact integer arithmetic
 * (`4 × actual ≥ 3 × threshold`) so there is no floating-point rounding.
 */

export type NexusLevel = "OK" | "WATCH75" | "THRESHOLD_REVIEW" | "DATA_GAP";

export type NexusRule = {
  jurisdiction: string;
  ruleVersion: string;
  /** Threshold on the sales basis, in integer cents. */
  thresholdCents: number;
  /** Optional count limb. For a "> N transactions" rule set this to N + 1. */
  thresholdCount?: number;
  /** AND states need both limbs to cross; the 75% warning still fires on ANY limb. */
  operator?: "AND" | "OR";
};

export type NexusFact = {
  jurisdiction: string;
  ruleVersion: string;
  /** Observed gross receipts, in integer cents. null = missing/unknown. */
  observedCents?: number | null;
  /** Observed transaction count. null = missing/unknown. */
  observedCount?: number | null;
};

function atLeast75Percent(actual: number, threshold: number): boolean {
  return 4 * actual >= 3 * threshold;
}

/**
 * Evaluates one (fact, rule) pair. A missing value the rule needs is a
 * DATA_GAP, never a green zero. Crossing the real threshold outranks a 75%
 * warning. Counts are rounded up before comparison.
 */
export function computeNexusLevel(rule: NexusRule, fact: NexusFact): NexusLevel {
  const hasRevenue = fact.observedCents != null;
  const hasCount = fact.observedCount != null;
  const needsCount = rule.thresholdCount !== undefined;
  const operator = rule.operator ?? "OR";

  if (!hasRevenue) return "DATA_GAP";
  if (needsCount && !hasCount) return "DATA_GAP";

  const revenueCrossed = fact.observedCents! >= rule.thresholdCents;
  const countCrossed = needsCount && Math.ceil(fact.observedCount!) >= rule.thresholdCount!;
  const crossed =
    operator === "AND" ? revenueCrossed && (needsCount ? countCrossed : true) : revenueCrossed || countCrossed;
  if (crossed) return "THRESHOLD_REVIEW";

  const revenueWatch = atLeast75Percent(fact.observedCents!, rule.thresholdCents);
  const countWatch = needsCount && atLeast75Percent(Math.ceil(fact.observedCount!), rule.thresholdCount!);
  if (revenueWatch || countWatch) return "WATCH75";

  return "OK";
}

export type NexusAlert = {
  jurisdiction: string;
  ruleVersion: string;
  dimension: "revenue" | "transactions";
  level: Exclude<NexusLevel, "OK" | "DATA_GAP">;
  observed: number | null;
  threshold: number;
};

export type NexusRuleSet = NexusRule;

/**
 * Emits at most one alert per (jurisdiction, rule_version, dimension, level)
 * in a single evaluation run. Callers persist the returned alerts; repeated
 * deliveries for the same dedupe key must not spam.
 */
export function evaluateNexus(
  rules: NexusRuleSet[],
  facts: Record<string, { observedCents?: number | null; observedCount?: number | null }>,
): NexusAlert[] {
  const alerts: NexusAlert[] = [];
  const seen = new Set<string>();
  for (const rule of rules) {
    const fact = facts[rule.jurisdiction] ?? {};
    const level = computeNexusLevel(rule, {
      jurisdiction: rule.jurisdiction,
      ruleVersion: rule.ruleVersion,
      observedCents: fact.observedCents,
      observedCount: fact.observedCount,
    });
    if (level !== "WATCH75" && level !== "THRESHOLD_REVIEW") continue;
    const dimensions: ("revenue" | "transactions")[] = ["revenue"];
    if (rule.thresholdCount !== undefined) dimensions.push("transactions");
    for (const dimension of dimensions) {
      const observed = dimension === "revenue" ? (fact.observedCents ?? null) : (fact.observedCount ?? null);
      const threshold = dimension === "revenue" ? rule.thresholdCents : (rule.thresholdCount ?? 0);
      const key = `${rule.jurisdiction}|${rule.ruleVersion}|${dimension}|${level}`;
      if (seen.has(key)) continue;
      seen.add(key);
      alerts.push({ jurisdiction: rule.jurisdiction, ruleVersion: rule.ruleVersion, dimension, level, observed, threshold });
    }
  }
  return alerts;
}
