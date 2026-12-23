import { remainingPreviews } from "@/lib/preview-availability";
import { NextResponse } from "next/server";
import { jsonError } from "@/lib/http";
import { readJob, toPublicPreview } from "@/lib/jobs";
import { AppError } from "@/lib/errors";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(_request: Request, context: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await context.params;
    const job = await readJob(id);
    if (!job) throw new AppError("Preview not found.", 404);
    const preview = toPublicPreview(job);
    if (preview.deleteAfter && Date.parse(preview.deleteAfter) <= Date.now()) throw new AppError("Preview expired.", 410);
    const remaining = preview.status === "ready" ? await remainingPreviews() : undefined;
    return NextResponse.json({ ...preview, remaining }, { headers: { "Cache-Control": "private, no-store" } });
  } catch (error) {
    return jsonError(error);
  }
}
