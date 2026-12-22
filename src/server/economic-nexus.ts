/**
 * US Economic Nexus early-warning monitor (v2.4). This is a threshold log, not
 * a tax opinion and not a decision to collect tax. All dollar amounts are
 * integer cents; the 75% early warning uses exact integer arithmetic
 * (`4 × actual ≥ 3 × threshold`) so there is no floating-point rounding.
 *
 * The per-state table below is a STARTING POINT, not verified tax advice.
 * Verify each rule against its official tax authority and record the source URL
 * and check date. A state with no rule (or missing fact data) is DATA_GAP, never OK.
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
  /** Official tax-authority URL. Fill this in when the rule is verified. */
  sourceUrl?: string;
  /** ISO date the rule was last checked against the authority. */
  verifiedAt?: string;
  /** Non-sales-tax states are excluded from this monitor. */
  exempt?: boolean;
};

export type NexusFact = {
  jurisdiction: string;
  ruleVersion: string;
  /** Observed gross receipts, in integer cents. null = missing/unknown. */
  observedCents?: number | null;
  /** Observed transaction count. null = missing/unknown. */
  observedCount?: number | null;
};

const cents = (usd: number): number => Math.round(usd * 100);

/**
 * Starting-point, versioned per-state rules (2026-12-22). NOT verified facts:
 * verify each against its authority and keep the source URL and check date.
 * Do not add states under "etc." without checking them individually.
 */
export const DEFAULT_US_NEXUS_RULES: NexusRule[] = [
  // $500,000 sales only (no transaction count)
  { jurisdiction: "CA", ruleVersion: "2026-12-22", thresholdCents: cents(500_000), sourceUrl: "https://www.cdtfa.ca.gov/formspubs/pub73.pdf" },
  { jurisdiction: "TX", ruleVersion: "2026-12-22", thresholdCents: cents(500_000), sourceUrl: "https://comptroller.texas.gov/taxes/sales/" },
  // $500,000 AND >100 transactions
  { jurisdiction: "NY", ruleVersion: "2026-12-22", thresholdCents: cents(500_000), thresholdCount: 101, operator: "AND", sourceUrl: "https://www.tax.ny.gov/pubs_and_bulls/publications/sales/nexus.htm" },
  // $100,000 AND 200 transactions
  { jurisdiction: "CT", ruleVersion: "2026-12-22", thresholdCents: cents(100_000), thresholdCount: 200, operator: "AND", sourceUrl: "https://portal.ct.gov/drs" },
  // $250,000 sales only
  { jurisdiction: "AL", ruleVersion: "2026-12-22", thresholdCents: cents(250_000), sourceUrl: "https://revenue.alabama.gov/sales-use/" },
  { jurisdiction: "MS", ruleVersion: "2026-12-22", thresholdCents: cents(250_000), sourceUrl: "https://www.dor.ms.gov/business/sales-and-use-tax" },
  // $100,000 sales only (no 200-transaction limb)
  { jurisdiction: "FL", ruleVersion: "2026-12-22", thresholdCents: cents(100_000), sourceUrl: "https://floridarevenue.com/taxes/taxesfees/Pages/sales_tax.aspx" },
  { jurisdiction: "KY", ruleVersion: "2026-12-22", thresholdCents: cents(100_000), sourceUrl: "https://taxanswers.ky.gov/Sales-and-Excise-Taxes/Pages/Remote-Retailers-Marketplace-Providers-FAQs.aspx" },
  { jurisdiction: "CO", ruleVersion: "2026-12-22", thresholdCents: cents(100_000), sourceUrl: "https://tax.colorado.gov/" },
  { jurisdiction: "WA", ruleVersion: "2026-12-22", thresholdCents: cents(100_000), sourceUrl: "https://dor.wa.gov/" },
  { jurisdiction: "SD", ruleVersion: "2026-12-22", thresholdCents: cents(100_000), sourceUrl: "https://dor.sd.gov/" },
  { jurisdiction: "ND", ruleVersion: "2026-12-22", thresholdCents: cents(100_000), sourceUrl: "https://www.tax.nd.gov/" },
  { jurisdiction: "IN", ruleVersion: "2026-12-22", thresholdCents: cents(100_000), sourceUrl: "https://www.in.gov/dor/" },
  { jurisdiction: "NC", ruleVersion: "2026-12-22", thresholdCents: cents(100_000), sourceUrl: "https://www.ncdor.gov/" },
  { jurisdiction: "UT", ruleVersion: "2026-12-22", thresholdCents: cents(100_000), sourceUrl: "https://tax.utah.gov/" },
  // $100,000 OR 200 transactions (named states only; verify each "etc." state)
  { jurisdiction: "NJ", ruleVersion: "2026-12-22", thresholdCents: cents(100_000), thresholdCount: 200, operator: "OR", sourceUrl: "https://www.nj.gov/treasury/taxation/" },
  { jurisdiction: "VA", ruleVersion: "2026-12-22", thresholdCents: cents(100_000), thresholdCount: 200, operator: "OR", sourceUrl: "https://www.tax.virginia.gov/" },
  { jurisdiction: "MD", ruleVersion: "2026-12-22", thresholdCents: cents(100_000), thresholdCount: 200, operator: "OR", sourceUrl: "https://www.marylandtaxes.gov/" },
  // Non-sales-tax states (excluded; AK local ARSTC is handled separately)
  { jurisdiction: "DE", ruleVersion: "2026-12-22", thresholdCents: 0, exempt: true },
  { jurisdiction: "MT", ruleVersion: "2026-12-22", thresholdCents: 0, exempt: true },
  { jurisdiction: "NH", ruleVersion: "2026-12-22", thresholdCents: 0, exempt: true },
  { jurisdiction: "OR", ruleVersion: "2026-12-22", thresholdCents: 0, exempt: true },
];

export function ruleForState(state: string): NexusRule | undefined {
  return DEFAULT_US_NEXUS_RULES.find((rule) => rule.jurisdiction === state);
}

function atLeast75Percent(actual: number, threshold: number): boolean {
  return 4 * actual >= 3 * threshold;
}

function revenueLevel(observedCents: number, thresholdCents: number): Exclude<NexusLevel, "OK" | "DATA_GAP"> | "OK" {
  if (observedCents >= thresholdCents) return "THRESHOLD_REVIEW";
  if (atLeast75Percent(observedCents, thresholdCents)) return "WATCH75";
  return "OK";
}

function transactionsLevel(observedCount: number, thresholdCount: number): Exclude<NexusLevel, "OK" | "DATA_GAP"> | "OK" {
  const count = Math.ceil(observedCount);
  if (count >= thresholdCount) return "THRESHOLD_REVIEW";
  if (atLeast75Percent(count, thresholdCount)) return "WATCH75";
  return "OK";
}

/**
 * Evaluates one (fact, rule) pair into a single combined level. A missing value
 * the rule needs is DATA_GAP, never a green zero. AND states need both limbs to
 * cross; the 75% warning fires on ANY limb. Counts are rounded up.
 */
export function computeNexusLevel(rule: NexusRule, fact: NexusFact): NexusLevel {
  if (rule.exempt) return "OK";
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
  level: Exclude<NexusLevel, "OK">;
  observed: number | null;
  threshold: number;
};

export type NexusRuleSet = NexusRule;

/**
 * Emits one alert per (jurisdiction, rule_version, dimension, level) that
 * actually reached WATCH75 / THRESHOLD_REVIEW / DATA_GAP. Each dimension is
 * evaluated independently so a dual-limb state that only crossed revenue emits
 * a revenue alert, never a false transactions alert. A fact state with no rule
 * is a DATA_GAP, never OK.
 */
export function evaluateNexus(
  rules: NexusRuleSet[],
  facts: Record<string, { observedCents?: number | null; observedCount?: number | null }>,
): NexusAlert[] {
  const alerts: NexusAlert[] = [];
  const seen = new Set<string>();
  const ruleByState = new Map(rules.map((rule) => [rule.jurisdiction, rule]));

  const push = (alert: NexusAlert) => {
    const key = `${alert.jurisdiction}|${alert.ruleVersion}|${alert.dimension}|${alert.level}`;
    if (seen.has(key)) return;
    seen.add(key);
    alerts.push(alert);
  };

  for (const rule of rules) {
    if (rule.exempt) continue;
    const fact = facts[rule.jurisdiction];
    if (!fact) continue; // no data for this state in this run

    if (fact.observedCents != null) {
      const level = revenueLevel(fact.observedCents, rule.thresholdCents);
      if (level !== "OK") {
        push({ jurisdiction: rule.jurisdiction, ruleVersion: rule.ruleVersion, dimension: "revenue", level, observed: fact.observedCents, threshold: rule.thresholdCents });
      }
    } else if (rule.thresholdCount === undefined) {
      push({ jurisdiction: rule.jurisdiction, ruleVersion: rule.ruleVersion, dimension: "revenue", level: "DATA_GAP", observed: null, threshold: rule.thresholdCents });
    }

    if (rule.thresholdCount !== undefined) {
      if (fact.observedCount != null) {
        const level = transactionsLevel(fact.observedCount, rule.thresholdCount);
        if (level !== "OK") {
          push({ jurisdiction: rule.jurisdiction, ruleVersion: rule.ruleVersion, dimension: "transactions", level, observed: fact.observedCount, threshold: rule.thresholdCount });
        }
      } else {
        push({ jurisdiction: rule.jurisdiction, ruleVersion: rule.ruleVersion, dimension: "transactions", level: "DATA_GAP", observed: null, threshold: rule.thresholdCount });
      }
    }
  }

  // Any observed state with no rule is unverified → DATA_GAP, never a silent OK.
  for (const state of Object.keys(facts)) {
    if (ruleByState.has(state)) continue;
    push({ jurisdiction: state, ruleVersion: "unverified", dimension: "revenue", level: "DATA_GAP", observed: null, threshold: 0 });
  }

  return alerts;
}
