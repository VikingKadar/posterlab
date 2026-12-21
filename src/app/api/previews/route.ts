import { after, NextResponse } from "next/server";
import { AppError } from "@/lib/errors";
import { clientIp, jsonError } from "@/lib/http";
import { processPreview, startPreview } from "@/lib/previews";
import { ensureSession } from "@/lib/session";

export const runtime = "nodejs";
export const maxDuration = 300;
export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  try {
    const sessionId = await ensureSession();
    const form = await request.formData();
    const styleId = String(form.get("styleId") ?? "");
    const turnstileToken = form.get("turnstileToken");
    const visitorId = form.get("visitorId");
    const photo = await readPhoto(form.get("photo"));
    if (!photo) throw new AppError("Upload a photo to continue.");
    const created = await startPreview({
      sessionId,
      visitorId: typeof visitorId === "string" ? visitorId : undefined,
      ip: clientIp(request.headers),
      styleId,
      turnstileToken: typeof turnstileToken === "string" ? turnstileToken : undefined,
      files: [{ bytes: photo }],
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
  if (value === null || typeof value === "string") return null;
  if (value.size === 0) return null;
  return Buffer.from(await value.arrayBuffer());
}
