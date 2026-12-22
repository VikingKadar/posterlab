/** Validates success, action AND hostname. The token is valid for 300 seconds and for one use. */
export async function checkTurnstile(input: { token?: string; ip?: string; secret: string; action: string; hostnames: string[] }, fetchImpl: typeof fetch = fetch): Promise<boolean> {
  if (!input.token || input.token.length > 2048) return false;
  const res = await fetchImpl("https://challenges.cloudflare.com/turnstile/v0/siteverify", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ secret: input.secret, response: input.token, remoteip: input.ip, idempotency_key: crypto.randomUUID() }),
    signal: AbortSignal.timeout(5_000),
  });
  if (!res.ok) return false;
  const r = (await res.json()) as { success?: boolean; action?: string; hostname?: string };
  return r.success === true && r.action === input.action && input.hostnames.includes(r.hostname ?? "");
}
