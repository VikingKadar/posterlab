export type ModerationResult = { ok: true; skipped: true };

/**
 * The launch plan wants a check that the upload shows a person or a pet and is not
 * disallowed content. That needs a vision model, which would be a paid call.
 * This foundation records the check as skipped. Do not describe it as active.
 */
export async function screenUpload(): Promise<ModerationResult> {
  return { ok: true, skipped: true };
}
