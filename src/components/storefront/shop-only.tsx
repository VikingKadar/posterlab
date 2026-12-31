"use client";

import { usePathname } from "next/navigation";
import { collections } from "@/lib/studio-flow";

/** The read-only galleries have their own navigation and no shopping or deadline prompts. */
export function ShopOnly({ children, offer = false }: { children: React.ReactNode; offer?: boolean }) {
  const pathname = usePathname().replace(/\/+$/, "");
  if (offer && ["/contact", "/privacy", "/success"].includes(pathname)) return null;
  return collections.some(({ path }) => pathname === "/" + path) ? null : children;
}
