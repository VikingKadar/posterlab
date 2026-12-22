import type { Metadata } from "next";
import { LandingPage } from "@/components/landing-page";
import { landingContent, landingMetadata } from "@/lib/seo";

export const metadata: Metadata = landingMetadata(landingContent("the-royal"));

export default function RoyalPage() {
  return <LandingPage slug="the-royal" content={landingContent("the-royal")} />;
}
