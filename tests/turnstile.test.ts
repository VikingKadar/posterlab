import { afterEach, describe, expect, it } from "vitest";
import { AppError } from "@/lib/errors";
import { verifyTurnstile } from "@/lib/turnstile";

const original = process.env.TURNSTILE_SECRET_KEY;

afterEach(() => {
  if (original === undefined) delete process.env.TURNSTILE_SECRET_KEY;
  else process.env.TURNSTILE_SECRET_KEY = original;
});

describe("turnstile", () => {
  it("skips the check when no secret is configured", async () => {
    delete process.env.TURNSTILE_SECRET_KEY;
    await expect(verifyTurnstile({ token: undefined })).resolves.toEqual({ ok: true, skipped: true });
  });

  it("requires a token and a successful siteverify response when configured", async () => {
    process.env.TURNSTILE_SECRET_KEY = "secret";
    await expect(verifyTurnstile({ token: undefined })).rejects.toBeInstanceOf(AppError);
    const fetchImpl = (async () => new Response(JSON.stringify({ success: true }), { status: 200 })) as typeof fetch;
    await expect(verifyTurnstile({ token: "token", fetchImpl })).resolves.toEqual({
      ok: true,
      skipped: false,
    });
  });
});
