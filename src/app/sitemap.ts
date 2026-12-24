import { offers } from "@/lib/catalog";
import type { MetadataRoute } from "next";
import { siteUrl } from "@/lib/seo";

const PATHS = [
  "/",
  "/create",
  ...offers.map((offer) => offer.path),
  "/about",
  "/shipping-returns",
  "/terms",
  "/privacy",
  "/custom-dog-portrait",
  "/custom-cat-portrait",
  "/styles/the-gallery",
  "/styles/the-scandinavian",
  "/styles/the-royal",
  "/valentines-pet-portrait",
  "/custom-pet-portrait-guide",
  "/contact",
  "/order-status",
];

export default function sitemap(): MetadataRoute.Sitemap {
  const base = siteUrl();
  return PATHS.map((path) => ({
    url: `${base}${path}`,
    lastModified: new Date(),
    changeFrequency: "weekly",
    priority: path === "/" ? 1 : 0.7,
  }));
}
