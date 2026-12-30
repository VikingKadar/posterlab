import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Keep the mobile test store independent of the existing studio and standard build.
  distDir: process.env.POSTERLAB_FLOWS === "1" ? "build/flows" : ".next",
  serverExternalPackages: ["sharp", "heic-convert"],
  devIndicators: false,
};

export default nextConfig;
