import { NextResponse } from "next/server";
import { AppError } from "@/lib/errors";
import { jsonError } from "@/lib/http";
import { readJob } from "@/lib/jobs";
import { verifyPrintSignature } from "@/lib/signed-url";
import { readDataFile } from "@/lib/storage";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Signed, short-lived URL used only so Artelo can download the paid print master. */
export async function GET(request: Request, context: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await context.params;
    const url = new URL(request.url);
    if (!verifyPrintSignature(id, url.searchParams.get("expires"), url.searchParams.get("signature"))) {
      throw new AppError("This print link is invalid or has expired.", 403);
    }
    const job = await readJob(id);
    if (!job) throw new AppError("Print not found.", 404);
    if (!job.paidAt || !job.print) throw new AppError("The print file is not available.", 403);
    const bytes = await readDataFile(job.print.relativePath);
    return new NextResponse(new Uint8Array(bytes), {
      headers: {
        "Content-Type": job.print.mimeType,
        "Content-Length": String(bytes.length),
        "Cache-Control": "private, no-store",
        "Content-Disposition": `inline; filename="posterlab-${id}.jpg"`,
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch (error) {
    return jsonError(error);
  }
}
