import type { Metadata } from "next";
import { LandingPage } from "@/components/landing-page";
import { landingContent, landingMetadata } from "@/lib/seo";

export const metadata: Metadata = landingMetadata(landingContent("custom-cat-portrait"));

export default function CustomCatPortraitPage() {
  return <LandingPage slug="custom-cat-portrait" content={landingContent("custom-cat-portrait")} />;
}
