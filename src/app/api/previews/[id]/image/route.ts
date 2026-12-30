import { NextResponse } from "next/server";
import { AppError } from "@/lib/errors";
import { previewError, previewHeaders, requireOwnedPreview } from "@/lib/preview-access";
import { readDataFile } from "@/lib/storage";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Only the owner's low-resolution watermarked JPEG may leave the preview store. */
export async function GET(_request: Request, context: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await context.params;
    const job = await requireOwnedPreview(id);
    if (job.status !== "ready" || job.preview?.relativePath !== `previews/${id}.jpg` ||
        job.preview.mimeType !== "image/jpeg") throw new AppError("The preview is not ready.", 404);
    const bytes = await readDataFile(job.preview.relativePath);
    return new NextResponse(new Uint8Array(bytes), {
      headers: {
        "Content-Type": job.preview.mimeType,
        "Content-Length": String(bytes.length),
        ...previewHeaders,
        "Cross-Origin-Resource-Policy": "same-origin",
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch (error) {
    return previewError(error);
  }
}
