import { after, NextResponse } from "next/server";
import { previewError, previewHeaders, requireOwnedPreview } from "@/lib/preview-access";
import { processPreview, retryPreview } from "@/lib/previews";

export const runtime = "nodejs";
export const maxDuration = 300;
export const dynamic = "force-dynamic";

export async function POST(_request: Request, context: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await context.params;
    await requireOwnedPreview(id);
    await retryPreview(id);
    after(() => processPreview(id));
    return NextResponse.json({ id, status: "queued" }, { headers: previewHeaders });
  } catch (error) {
    return previewError(error);
  }
}
