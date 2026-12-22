import { describe, expect, it } from "vitest";
import { RETRY_DELAY_MINUTES, retryDelayMinutes } from "@/lib/tracking";

describe("per-platform retry schedule", () => {
  it("backs off through 1/5/15/60/180/360 minutes and stays at the last rung", () => {
    expect([...RETRY_DELAY_MINUTES]).toEqual([1, 5, 15, 60, 180, 360]);
    expect(retryDelayMinutes(0)).toBe(1);
    expect(retryDelayMinutes(1)).toBe(5);
    expect(retryDelayMinutes(2)).toBe(15);
    expect(retryDelayMinutes(3)).toBe(60);
    expect(retryDelayMinutes(4)).toBe(180);
    expect(retryDelayMinutes(5)).toBe(360);
    expect(retryDelayMinutes(6)).toBe(360);
    expect(retryDelayMinutes(99)).toBe(360);
  });
});
