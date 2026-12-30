import { remainingPreviews } from "@/lib/preview-availability";
import { NextResponse } from "next/server";
import { toPublicPreview } from "@/lib/jobs";
import { previewError, previewHeaders, requireOwnedPreview } from "@/lib/preview-access";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(_request: Request, context: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await context.params;
    const job = await requireOwnedPreview(id);
    const preview = toPublicPreview(job);
    const remaining = preview.status === "ready" ? await remainingPreviews() : undefined;
    return NextResponse.json({ ...preview, remaining }, { headers: previewHeaders });
  } catch (error) {
    return previewError(error);
  }
}
