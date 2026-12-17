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

export function retentionDays(): number {
  const parsed = Number(process.env.PHOTO_RETENTION_DAYS || 30);
  if (!Number.isFinite(parsed) || parsed <= 0) return 30;
  return Math.floor(parsed);
}

export function deletionDeadline(createdAt: Date, days = retentionDays()): Date {
  return new Date(createdAt.getTime() + days * 24 * 60 * 60 * 1000);
}

export function allowIndexing(): boolean {
  return process.env.NEXT_PUBLIC_ALLOW_INDEXING === "true";
}
