import { createHmac, timingSafeEqual } from "node:crypto";
import { AppError } from "@/lib/errors";

const DEFAULT_TTL_SECONDS = 72 * 60 * 60; // 259200

function signingSecret(): string {
  const configured = process.env.RECOVERY_LINK_SECRET;
  if (configured) return configured;
  if (process.env.NODE_ENV === "production") {
    throw new AppError("RECOVERY_LINK_SECRET must be set in production.", 500, "RECOVERY_LINK_SECRET_MISSING");
  }
  if (process.env.NODE_ENV === "test") return "posterlab-test-recovery-secret";
  return "posterlab-local-recovery-secret";
}

export function recoveryTtlSeconds(): number {
  const raw = process.env.RECOVERY_LINK_TTL_SECONDS;
  const parsed = raw === undefined ? DEFAULT_TTL_SECONDS : Number(raw);
  if (!Number.isFinite(parsed) || parsed <= 0) return DEFAULT_TTL_SECONDS;
  return Math.floor(parsed);
}

/** HMAC-SHA256 over `${previewId}.${expiresUnix}`, `token = ${expiresUnix}.${signature}`. */
export function signRecoveryToken(previewId: string, options: { nowMs?: number; ttlSeconds?: number } = {}): string {
  const expiresUnix = Math.floor((options.nowMs ?? Date.now()) / 1000) + (options.ttlSeconds ?? recoveryTtlSeconds());
  const signature = createHmac("sha256", signingSecret()).update(`${previewId}.${expiresUnix}`).digest("hex");
  return `${expiresUnix}.${signature}`;
}

export function verifyRecoveryToken(previewId: string, token: string, nowMs = Date.now()): boolean {
  const dot = token.indexOf(".");
  if (dot <= 0) return false;
  const expiresRaw = token.slice(0, dot);
  const signature = token.slice(dot + 1);
  const expires = Number(expiresRaw);
  if (!Number.isFinite(expires) || !Number.isInteger(expires) || !signature) return false;
  if (expires < Math.floor(nowMs / 1000)) return false;
  const expected = Buffer.from(
    createHmac("sha256", signingSecret()).update(`${previewId}.${expires}`).digest("hex"),
    "utf8",
  );
  const actual = Buffer.from(signature, "utf8");
  return expected.length === actual.length && timingSafeEqual(expected, actual);
}

export function buildRecoveryUrl(previewId: string, origin: string, options: { nowMs?: number; expiresAt?: string | null } = {}): string {
  const base = origin.replace(/\/$/, "");
  const nowMs = options.nowMs ?? Date.now();
  const remaining = options.expiresAt ? Math.floor((Date.parse(options.expiresAt) - nowMs) / 1000) : Infinity;
  const ttlSeconds = Math.min(recoveryTtlSeconds(), remaining);
  if (!(ttlSeconds > 0)) return "";
  const token = signRecoveryToken(previewId, { nowMs, ttlSeconds });
  return `${base}/preview/${previewId}?r=${encodeURIComponent(token)}`;
}
