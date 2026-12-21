import { cookies } from "next/headers";
import { createId } from "@/lib/ids";

export const SESSION_COOKIE = "posterlab_sid";
const THIRTY_DAYS = 60 * 60 * 24 * 30;

/** Call from a Route Handler. Next.js does not allow cookie writes in a page. */
export async function ensureSession(): Promise<string> {
  const jar = await cookies();
  const existing = jar.get(SESSION_COOKIE)?.value;
  if (existing && /^[a-f0-9]{32}$/.test(existing)) return existing;
  const id = createId();
  jar.set(SESSION_COOKIE, id, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: THIRTY_DAYS,
  });
  return id;
}
