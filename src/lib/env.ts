import type { IntegrationStatus } from "@/lib/types";

export function integrationStatus(): IntegrationStatus {
  const stripeKey = process.env.STRIPE_SECRET_KEY ?? "";
  const arteloKey = Boolean(process.env.ARTELO_API_KEY);
  const arteloLive = process.env.ARTELO_ALLOW_LIVE_ORDERS === "true";
  return {
    image: process.env.GEMINI_API_KEY ? "gemini" : "mock",
    payments: !stripeKey ? "mock" : stripeKey.startsWith("sk_live") ? "live" : "test",
    printer: !arteloKey ? "mock" : arteloLive ? "live" : "test",
  };
}

export function configuredAppUrl(): string | undefined {
  const value = process.env.NEXT_PUBLIC_APP_URL?.trim();
  return value ? value.replace(/\/$/, "") : undefined;
}

export function appOrigin(request: Request): string {
  const configured = configuredAppUrl();
  if (configured) return configured;
  const host = request.headers.get("x-forwarded-host") ?? request.headers.get("host") ?? "localhost:3000";
  const forwardedProto = request.headers.get("x-forwarded-proto");
  const proto =
    forwardedProto ??
    (host.startsWith("localhost") || host.startsWith("127.0.0.1") ? "http" : "https");
  return `${proto}://${host}`;
}

export function publicOrigin(): string {
  return configuredAppUrl() ?? "http://localhost:3000";
}

function numberInRange(raw: string | undefined, fallback: number, min: number, max: number): number {
  const parsed = Number(raw ?? fallback);
  if (!Number.isFinite(parsed) || parsed < min) return fallback;
  return Math.min(Math.floor(parsed), max);
}

/** Unpurchased uploads/previews must be deleted within 24–72h. Default 72h (matches the recovery link). */
export function unpurchasedRetentionHours(): number {
  return numberInRange(process.env.UNPURCHASED_RETENTION_HOURS, 72, 24, 72);
}

export function unpurchasedDeleteAfter(createdAt: Date): Date {
  return new Date(createdAt.getTime() + unpurchasedRetentionHours() * 60 * 60 * 1000);
}

/** Purchased customer photos are deleted 30 days after delivery. */
export function purchasedRetentionDays(): number {
  const parsed = Number(process.env.PURCHASED_RETENTION_DAYS || 30);
  if (!Number.isFinite(parsed) || parsed < 1) return 30;
  return Math.floor(parsed);
}

export function purchasedDeleteAfter(deliveredAt: Date): Date {
  return new Date(deliveredAt.getTime() + purchasedRetentionDays() * 24 * 60 * 60 * 1000);
}

/** Kept for callers that still want the simple created+days helper. */
export function deletionDeadline(createdAt: Date, days = 2): Date {
  return new Date(createdAt.getTime() + days * 24 * 60 * 60 * 1000);
}

export function allowIndexing(): boolean {
  return process.env.NEXT_PUBLIC_ALLOW_INDEXING === "true";
}

export function aiDailyBudgetUsd(): number {
  const parsed = Number(process.env.AI_DAILY_BUDGET_USD || 25);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : 25;
}

/** Conservative all-in estimate per Nano Banana 3 2K preview (image + prompt/thinking tokens). */
export function aiPreviewCostUsd(): number {
  const parsed = Number(process.env.GEMINI_PREVIEW_COST_USD || 0.06);
  return Number.isFinite(parsed) && parsed >= 0 ? parsed : 0.06;
}

export function orderByDateLabel(): string {
  return process.env.NEXT_PUBLIC_ORDER_BY_DATE?.trim() || "January 27, 2027";
}

export function metaCapiEnabled(): boolean {
  return process.env.META_CAPI_ENABLED === "true";
}
