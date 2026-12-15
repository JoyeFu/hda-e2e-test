import { defineConfig } from "@playwright/test";
export default defineConfig({
  testDir: "./tests",
  testMatch: "**/signed.auth.ts",
  workers: 1,
  timeout: 400000,
  retries: 0,
  outputDir: ".runtime/auth/results",
  reporter: "list",
  preserveOutput: "never",
  use: { trace: "off", screenshot: "off", video: "off", actionTimeout: 15000 },
});
