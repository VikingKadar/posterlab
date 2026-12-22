import type { Metadata } from "next";
import { LandingPage } from "@/components/landing-page";
import { landingContent, landingMetadata } from "@/lib/seo";

export const metadata: Metadata = landingMetadata(landingContent("custom-dog-portrait"));

export default function CustomDogPortraitPage() {
  return <LandingPage slug="custom-dog-portrait" content={landingContent("custom-dog-portrait")} />;
}
