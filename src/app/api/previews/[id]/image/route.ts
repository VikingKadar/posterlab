import { NextResponse } from "next/server";
import { AppError } from "@/lib/errors";
import { jsonError } from "@/lib/http";
import { readJob } from "@/lib/jobs";
import { readDataFile } from "@/lib/storage";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: Request, context: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await context.params;
    const job = await readJob(id);
    if (!job) throw new AppError("Preview not found.", 404);
    const variant = new URL(request.url).searchParams.get("variant") ?? "preview";
    if (variant === "print") {
      if (!job.paidAt || !job.print) throw new AppError("The print file is not available.", 403);
      return imageResponse(await readDataFile(job.print.relativePath), job.print.mimeType);
    }
    if (!job.preview) throw new AppError("The preview is not ready.", 404);
    return imageResponse(await readDataFile(job.preview.relativePath), job.preview.mimeType);
  } catch (error) {
    return jsonError(error);
  }
}

function imageResponse(bytes: Buffer, mimeType: string): NextResponse {
  return new NextResponse(new Uint8Array(bytes), {
    headers: {
      "Content-Type": mimeType,
      "Content-Length": String(bytes.length),
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
