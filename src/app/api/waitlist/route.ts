import { appendFile, mkdir } from "node:fs/promises";
import path from "node:path";
import { NextResponse } from "next/server";
import { AppError } from "@/lib/errors";
import { jsonError } from "@/lib/http";
import { dataDir } from "@/lib/storage";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Email capture for the "High demand right now" fallback. Stores locally; sends nothing. */
export async function POST(request: Request) {
  try {
    const body = (await request.json()) as { email?: unknown; source?: unknown };
    const email = typeof body.email === "string" ? body.email.trim().toLowerCase() : "";
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 254) {
      throw new AppError("Enter a valid email address.");
    }
    const directory = dataDir();
    await mkdir(directory, { recursive: true });
    const record = {
      email,
      source: typeof body.source === "string" ? body.source.slice(0, 60) : "high-demand",
      createdAt: new Date().toISOString(),
    };
    await appendFile(path.join(directory, "waitlist.jsonl"), `${JSON.stringify(record)}\n`, "utf8");
    return NextResponse.json({ ok: true });
  } catch (error) {
    return jsonError(error);
  }
}
