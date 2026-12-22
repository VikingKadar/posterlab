import type { Metadata } from "next";
import { LandingPage } from "@/components/landing-page";
import { landingContent, landingMetadata } from "@/lib/seo";

export const metadata: Metadata = landingMetadata(landingContent("the-scandinavian"));

export default function ScandinavianPage() {
  return <LandingPage slug="the-scandinavian" content={landingContent("the-scandinavian")} />;
}
