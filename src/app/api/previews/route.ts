import { after } from "next/server";
import { NextResponse } from "next/server";
import { clientIp, jsonError } from "@/lib/http";
import { processPreview, startPreview } from "@/lib/previews";
import { ensureSession } from "@/lib/session";
import { AppError } from "@/lib/errors";

export const runtime = "nodejs";
export const maxDuration = 300;
export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  try {
    const sessionId = await ensureSession();
    const form = await request.formData();
    const styleId = String(form.get("styleId") ?? "");
    const turnstileToken = form.get("turnstileToken");
    const photos = [await readPhoto(form.get("photo")), await readPhoto(form.get("photo2"))].filter(
      (photo): photo is Buffer => photo !== null,
    );
    const created = await startPreview({
      sessionId,
      ip: clientIp(request.headers),
      styleId,
      turnstileToken: typeof turnstileToken === "string" ? turnstileToken : undefined,
      files: photos.map((bytes) => ({ bytes })),
    });
    after(() => {
      void processPreview(created.id);
    });
    return NextResponse.json(created, { status: 202 });
  } catch (error) {
    return jsonError(error);
  }
}

async function readPhoto(value: FormDataEntryValue | null): Promise<Buffer | null> {
  if (value === null || typeof value === "string") {
    if (typeof value === "string" && value.length > 0) {
      throw new AppError("Upload the photo as a file.");
    }
    return null;
  }
  if (value.size === 0) return null;
  return Buffer.from(await value.arrayBuffer());
}
