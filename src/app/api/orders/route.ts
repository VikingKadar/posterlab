import { NextResponse } from "next/server";
import { AppError } from "@/lib/errors";
import { jsonError } from "@/lib/http";
import { findJobByCheckoutSession, toPublicPreview } from "@/lib/jobs";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  try {
    const sessionId = new URL(request.url).searchParams.get("session_id") ?? "";
    if (!sessionId || sessionId.length > 200) throw new AppError("Order not found.", 404);
    const job = await findJobByCheckoutSession(sessionId);
    if (!job) throw new AppError("Order not found.", 404);
    return NextResponse.json(toPublicPreview(job, sessionId));
  } catch (error) {
    return jsonError(error);
  }
}
