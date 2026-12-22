import { afterEach, describe, expect, it, vi } from "vitest";
import { buildRecoveryUrl, signRecoveryToken, verifyRecoveryToken } from "@/lib/recovery-link";

const NOW = 1_800_000_000_000; // ms

afterEach(() => {
  vi.unstubAllEnvs();
});

describe("recovery link", () => {
  it("accepts a valid token and rejects an expired one", () => {
    const token = signRecoveryToken("a".repeat(32), { nowMs: NOW });
    expect(verifyRecoveryToken("a".repeat(32), token, NOW)).toBe(true);
    expect(verifyRecoveryToken("a".repeat(32), token, NOW + (72 * 60 * 60 + 1) * 1000)).toBe(false);
  });

  it("rejects a tampered signature", () => {
    const token = signRecoveryToken("a".repeat(32), { nowMs: NOW });
    const [expires] = token.split(".");
    expect(verifyRecoveryToken("a".repeat(32), `${expires}.deadbeef`, NOW)).toBe(false);
  });

  it("rejects a token signed for a different preview", () => {
    const token = signRecoveryToken("a".repeat(32), { nowMs: NOW });
    expect(verifyRecoveryToken("b".repeat(32), token, NOW)).toBe(false);
  });

  it("throws in production without RECOVERY_LINK_SECRET", () => {
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("RECOVERY_LINK_SECRET", "");
    expect(() => signRecoveryToken("a".repeat(32))).toThrow(/RECOVERY_LINK_SECRET/);
    vi.stubEnv("NODE_ENV", "test");
  });

  it("builds a signed URL that verifies against the same preview", () => {
    const url = buildRecoveryUrl("a".repeat(32), "https://posterlab.ai", { nowMs: NOW });
    const parsed = new URL(url);
    expect(parsed.pathname).toBe("/preview/" + "a".repeat(32));
    expect(verifyRecoveryToken("a".repeat(32), parsed.searchParams.get("r") ?? "", NOW)).toBe(true);
  });
});
