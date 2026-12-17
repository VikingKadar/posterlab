import { after } from "next/server";
import { NextResponse } from "next/server";
import { jsonError } from "@/lib/http";
import { processPreview, retryPreview } from "@/lib/previews";

export const runtime = "nodejs";
export const maxDuration = 300;
export const dynamic = "force-dynamic";

export async function POST(_request: Request, context: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await context.params;
    await retryPreview(id);
    after(() => {
      void processPreview(id);
    });
    return NextResponse.json({ id, status: "queued" });
  } catch (error) {
    return jsonError(error);
  }
}
