"use client";

import Link from "next/link";
import { useEffect, useState, type ReactNode } from "react";

const KEEP = ["style", "angle", "offer", "utm_source", "utm_medium", "utm_campaign", "utm_content", "utm_term", "fbclid"];

export function FunnelLink({
  href,
  className,
  children,
  ...rest
}: {
  href: string;
  className?: string;
  children: ReactNode;
  "aria-describedby"?: string;
}) {
  const [resolved, setResolved] = useState(href);
  useEffect(() => {
    const current = new URLSearchParams(window.location.search);
    const next = new URL(href, window.location.origin);
    for (const key of KEEP) {
      const value = current.get(key);
      if (value && !next.searchParams.get(key)) next.searchParams.set(key, value);
    }
    setResolved(`${next.pathname}${next.search}`);
  }, [href]);
  return (
    <Link href={resolved} className={className} {...rest}>
      {children}
    </Link>
  );
}
