import { createHmac, timingSafeEqual } from "node:crypto";
import { AppError } from "@/lib/errors";

function signingSecret(): string {
  const configured = process.env.PRINT_URL_SIGNING_SECRET;
  if (configured) return configured;
  if (process.env.NODE_ENV === "test") return "posterlab-test-print-signing-secret";
  if (process.env.NODE_ENV === "production") {
    throw new AppError("PRINT_URL_SIGNING_SECRET must be set in production.", 500, "PRINT_URL_SIGNING_SECRET_MISSING");
  }
  return "posterlab-local-print-signing-secret";
}

export function printUrlTtlSeconds(): number {
  const raw = process.env.PRINT_URL_TTL_SECONDS;
  const parsed = raw === undefined ? 604800 : Number(raw);
  if (!Number.isFinite(parsed)) return 604800;
  return Math.max(3600, Math.floor(parsed));
}

export function printSignature(jobId: string, expires: number): string {
  return createHmac("sha256", signingSecret()).update(`${jobId}.${expires}`).digest("hex");
}

/** Short-lived, signed URL Artelo can download the 3675×4875 master from. */
export function signedPrintUrl(
  jobId: string,
  options: { baseUrl?: string; ttlSeconds?: number; nowMs?: number } = {},
): string {
  const base = (
    options.baseUrl ||
    process.env.PRINT_IMAGE_PUBLIC_BASE_URL ||
    process.env.NEXT_PUBLIC_APP_URL ||
    "http://localhost:3000"
  ).replace(/\/$/, "");
  if (process.env.ARTELO_API_KEY && !base.startsWith("https://")) {
    throw new AppError(
      "Artelo needs a public HTTPS print URL. Set PRINT_IMAGE_PUBLIC_BASE_URL to a public origin.",
      400,
      "PRINT_URL_NOT_PUBLIC",
    );
  }
  const expires = Math.floor((options.nowMs ?? Date.now()) / 1000) + (options.ttlSeconds ?? printUrlTtlSeconds());
  const signature = printSignature(jobId, expires);
  return `${base}/api/print/${jobId}?expires=${expires}&signature=${signature}`;
}

export function verifyPrintSignature(
  jobId: string,
  expiresRaw: string | null,
  signature: string | null,
  nowMs = Date.now(),
): boolean {
  const expires = Number(expiresRaw);
  if (!signature || !Number.isFinite(expires) || !Number.isInteger(expires)) return false;
  if (expires < Math.floor(nowMs / 1000)) return false;
  const expected = Buffer.from(printSignature(jobId, expires), "utf8");
  const actual = Buffer.from(signature, "utf8");
  return expected.length === actual.length && timingSafeEqual(expected, actual);
}
