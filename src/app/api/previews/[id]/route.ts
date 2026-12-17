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
    return NextResponse.json(toPublicPreview(job));
  } catch (error) {
    return jsonError(error);
  }
}
