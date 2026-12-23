import { NextResponse } from "next/server";
import { AppError } from "@/lib/errors";
import { jsonError } from "@/lib/http";
import { readJob, toPublicPreview } from "@/lib/jobs";
import { readDataFile } from "@/lib/storage";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Only the low-resolution watermarked preview is public to the preview page. */
export async function GET(_request: Request, context: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await context.params;
    const job = await readJob(id);
    if (!job) throw new AppError("Preview not found.", 404);
    const { deleteAfter } = toPublicPreview(job);
    if (deleteAfter && Date.parse(deleteAfter) <= Date.now()) throw new AppError("Preview expired.", 410);
    if (!job.preview) throw new AppError("The preview is not ready.", 404);
    const bytes = await readDataFile(job.preview.relativePath);
    return new NextResponse(new Uint8Array(bytes), {
      headers: {
        "Content-Type": job.preview.mimeType,
        "Content-Length": String(bytes.length),
        "Cache-Control": "private, no-store",
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch (error) {
    return jsonError(error);
  }
}
