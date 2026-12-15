import { defineConfig } from "@playwright/test";
export default defineConfig({
  testDir: "./tests",
  testMatch: "**/authenticated/*.auth.ts",
  workers: 1,
  globalTeardown: "./tests/support/cleanup.ts",
  timeout: 400000,
  retries: 0,
  outputDir: require("./scripts/artifacts.cjs").auth + "/work",
  reporter: [["list"], ["./auth/reporter.cjs"]],
  preserveOutput: "never",
  use: { trace: "off", screenshot: "off", video: "off", actionTimeout: 15000 },
});
