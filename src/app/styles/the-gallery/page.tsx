import type { Metadata } from "next";
import { LandingPage } from "@/components/landing-page";
import { landingContent, landingMetadata } from "@/lib/seo";

export const metadata: Metadata = landingMetadata(landingContent("the-gallery"));

export default function GalleryPage() {
  return <LandingPage slug="the-gallery" content={landingContent("the-gallery")} />;
}
