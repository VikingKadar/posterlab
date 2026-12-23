import type { MetadataRoute } from "next";
import { siteUrl } from "@/lib/seo";

// Only block API routes. Private pages carry their own noindex meta tags.
const DISALLOW = ["/api/"];

const ALLOWED_BOTS = ["OAI-SearchBot", "Googlebot", "Bingbot", "PerplexityBot", "ClaudeBot"];

export default function robots(): MetadataRoute.Robots {
  return {
    rules: [
      ...ALLOWED_BOTS.map((userAgent) => ({ userAgent, allow: "/", disallow: DISALLOW })),
      { userAgent: "*", allow: "/", disallow: DISALLOW },
    ],
    sitemap: `${siteUrl()}/sitemap.xml`,
  };
}
