import path from "node:path";
import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    environment: "node",
    include: ["tests/**/*.test.ts"],
    // The blueprint suite exercises the tested Redis-backed modules (quota, locks,
    // fulfillment). It is only included when a real Redis is available; otherwise
    // it is reported as NOT RUN rather than mocked or forced to pass.
    exclude: process.env.RUN_REDIS_TESTS === "1" ? [] : ["tests/v23/blueprint.test.ts"],
    fileParallelism: false,
  },
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "src"),
    },
  },
});
