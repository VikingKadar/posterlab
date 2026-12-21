import { randomBytes } from "node:crypto";

export function createId(): string {
  return randomBytes(16).toString("hex");
}

export function isJobId(value: string): boolean {
  return /^[a-f0-9]{32}$/.test(value);
}

/** Artelo orderId max length is 40. */
export function posterlabOrderId(previewId: string): string {
  const compact = previewId.replace(/[^a-zA-Z0-9]/g, "").slice(0, 36);
  return `pl${compact}`.slice(0, 40);
}
