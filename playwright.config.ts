import { defineConfig } from "@playwright/test";
export default defineConfig({
  testDir: "./tests",
  workers: 1,
  globalTeardown: "./tests/support/cleanup.ts",
  grep:
    process.env.LSP_ONLY === "1"
      ? /^(?=.*(?:LANG-0[12]|HOST-0[34]|ENV-01|SCHEMA-01))/
      : undefined,
  grepInvert:
    process.env.LSP_ONLY === "1"
      ? undefined
      : /LANG-0[12]|HOST-0[34]|ENV-01|SCHEMA-01/,
  timeout: 100000,
  use: { actionTimeout: 10000 },
  expect: { timeout: 7000 },
  reporter: [
    ["list"],
    ["json", { outputFile: "artifacts/reports/run-summary.json" }],
    ["html", { open: "never" }],
  ],
  outputDir:
    process.env.RECORD === "1"
      ? "record-results/" + String(Date.now())
      : "test-results/" + String(Date.now()),
  preserveOutput: process.env.SUITE_VIDEO_DIR
    ? "never"
    : process.env.RECORD === "1"
      ? "always"
      : "failures-only",
});
