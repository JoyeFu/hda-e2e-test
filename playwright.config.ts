import { defineConfig } from "@playwright/test";
const outputs = require("./scripts/artifacts.cjs");
export default defineConfig({
  testDir: "./tests",
  workers: 1,
  globalSetup: "./scripts/desktop-setup.cjs",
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
    ["json", { outputFile: outputs.summary }],
    ["html", { open: "never", outputFolder: outputs.playwright }],
    ["./scripts/report-index.cjs"],
  ],
  outputDir:
    process.env.RECORD === "1"
      ? outputs.recordings + "/" + Date.now()
      : outputs.desktop + "/" + Date.now(),
  preserveOutput: process.env.SUITE_VIDEO_DIR
    ? "never"
    : process.env.RECORD === "1" || process.env.SUITE_AUDIT === "1"
      ? "always"
      : "failures-only",
});
