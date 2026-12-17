import { AppError } from "@/lib/errors";

const SITEVERIFY = "https://challenges.cloudflare.com/turnstile/v0/siteverify";

export type TurnstileResult = { ok: true; skipped: boolean } | { ok: false; skipped: false };

/**
 * No-op when TURNSTILE_SECRET_KEY is unset, so local and test runs are not blocked.
 * When the secret is set, a missing or rejected token fails the request.
 */
export async function verifyTurnstile(input: {
  token: string | undefined;
  ip?: string;
  fetchImpl?: typeof fetch;
}): Promise<TurnstileResult> {
  const secret = process.env.TURNSTILE_SECRET_KEY;
  if (!secret) return { ok: true, skipped: true };
  if (!input.token) {
    throw new AppError("Confirm you are a person before making a preview.", 400);
  }
  const fetchImpl = input.fetchImpl ?? fetch;
  const body = new URLSearchParams();
  body.set("secret", secret);
  body.set("response", input.token);
  if (input.ip) body.set("remoteip", input.ip);
  const response = await fetchImpl(SITEVERIFY, { method: "POST", body });
  if (!response.ok) {
    throw new AppError("The person-check could not be completed. Try again.", 503);
  }
  const payload = (await response.json()) as { success?: boolean };
  if (!payload.success) {
    throw new AppError("The person-check was not accepted. Try again.", 400);
  }
  return { ok: true, skipped: false };
}
