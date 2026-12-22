import type { MetadataRoute } from "next";
import { siteUrl } from "@/lib/seo";

// Only block API routes. /preview, /checkout and /success stay crawlable so crawlers
// can read their <meta name="robots" content="noindex"> tags instead of a hard disallow.
const DISALLOW = ["/api/"];

export default function robots(): MetadataRoute.Robots {
  return {
    rules: [
      { userAgent: "OAI-SearchBot", allow: "/", disallow: DISALLOW },
      { userAgent: "Googlebot", allow: "/", disallow: DISALLOW },
      { userAgent: "*", allow: "/", disallow: DISALLOW },
    ],
    sitemap: `${siteUrl()}/sitemap.xml`,
  };
}
