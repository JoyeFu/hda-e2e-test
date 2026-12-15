import { cleanupAgents } from "./cleanup";
import { widenAssistant } from "./wide";
import { record } from "./record";
import {
  test as base,
  expect,
  chromium,
  type Page,
  type Browser,
} from "@playwright/test";
import { spawn } from "node:child_process";
import fs from "node:fs";
import path from "node:path";

const { target } = require("../../scripts/extension.cjs");
export const test = base.extend<{ workbench: Page }>({
  workbench: async ({}, use, info) => {
    const { root: ext, version } = target();
    info.annotations.push({ type: "pluginVersion", description: version });
    const code = process.env.CODE_EXE;
    if (!code) throw Error("缺少 VS Code 启动配置");
    info.annotations.push({
      type: "vscodeVersion",
      description: process.env.SUITE_VSCODE_VERSION,
    });
    const auth =
      info.title.startsWith("SIGNED-") && !!process.env.SUITE_LOGIN_PIPE;
    const root = info.outputPath("runtime");
    const profile = auth
      ? path.resolve(".runtime/auth/profile")
      : path.join(root, "profile");
    fs.mkdirSync(path.join(profile, "User"), { recursive: true });
    const dir = (s: string) => {
      const d = path.join(root, s);
      fs.mkdirSync(d, { recursive: true });
      return d;
    };
    fs.writeFileSync(
      path.join(dir("sample"), "Example.ets"),
      "const exampleValue: number = 42;\nconst secondValue = exampleValue;\n",
    );
    fs.writeFileSync(
      path.join(dir("sample"), "module.json5"),
      "{\n // sample\n module: {}\n}",
    );
    // Only initialize new test profiles. VS Code persists provider choices here.
    const ide =
      process.env.DEVECO_HOME ?? "D:/Program Files/Huawei/DevEcoStudio611";
    const settingsFile = path.join(profile, "User", "settings.json");
    if (!auth || !fs.existsSync(settingsFile))
      fs.writeFileSync(
        settingsFile,
        JSON.stringify({
          "security.workspace.trust.enabled": false,
          ...(auth
            ? {
                "window.dialogStyle": "custom",
                "workbench.externalBrowser": path.resolve(
                  ".runtime/auth/Open.exe",
                ),
              }
            : {}),
          "workbench.startupEditor": "none",
          "telemetry.telemetryLevel": "off",
          "update.mode": "none",
          "extensions.autoUpdate": false,
          "terminal.integrated.rightClickBehavior": "default",
          "terminal.integrated.defaultProfile.windows": "Command Prompt",
          "arkts.deveco.path": info.title.startsWith("ENV-")
            ? ""
            : fs.existsSync(ide)
              ? ide
              : "",
          "workbench.colorTheme": info.title.startsWith("LIGHT-")
            ? "Default Light Modern"
            : "Default Dark Modern",
        }),
      );
    if (auth) {
      // Auth profile is isolated from the interactive VS Code user settings.
      // Seed DeepSeek provider so SIGNED-AI can switch supplier vs custom models.
      const settings = JSON.parse(fs.readFileSync(settingsFile, "utf8")) as {
        "harmonybot.models"?: Array<Record<string, unknown>>;
      };
      const models = Array.isArray(settings["harmonybot.models"])
        ? settings["harmonybot.models"]
        : [];
      const hasFlash = models.some((m) => {
        const enabled = m.enabledModelIds;
        return (
          m.providerId === "deepseek" &&
          Array.isArray(enabled) &&
          enabled.includes("deepseek-flash") &&
          !!m.apiKey
        );
      });
      if (!hasFlash) {
        const customFile = path.join(
          process.env.USERPROFILE || "",
          ".harmonybot",
          "vscode-custom-models.json",
        );
        const custom = fs.existsSync(customFile)
          ? (
              JSON.parse(fs.readFileSync(customFile, "utf8")) as Array<{
                name?: string;
                apiKey?: string;
                url?: string;
              }>
            ).find((m) => m.name === "DeepSeek Flash E2E" && m.apiKey)
          : undefined;
        if (!custom?.apiKey)
          throw Error(
            "登录态 profile 缺少 DeepSeek 供应商，且 ~/.harmonybot/vscode-custom-models.json 无 DeepSeek Flash E2E 密钥可复用",
          );
        const rest = models.filter((m) => m.providerId !== "deepseek");
        settings["harmonybot.models"] = [
          ...rest,
          {
            id: "e2e-deepseek-flash",
            providerId: "deepseek",
            providerName: "DeepSeek",
            baseURL: custom.url || "https://api.deepseek.com",
            apiKey: custom.apiKey,
            enabledModelIds: ["deepseek-flash"],
            disabledModelIds: [],
          },
        ];
        fs.writeFileSync(settingsFile, JSON.stringify(settings));
      }
    }
    if (info.title.startsWith("HOST-03"))
      fs.writeFileSync(path.join(dir("sample"), "language.check"), "");
    if (info.title.startsWith("HOST-04"))
      fs.writeFileSync(path.join(dir("sample"), "snippets.check"), "");
    if (/^(HOST-|SCHEMA-)/.test(info.title)) {
      fs.writeFileSync(
        path.join(dir("sample"), "build-profile.json5"),
        JSON.stringify({
          app: { products: [{ name: "default", runtimeOS: "HarmonyOS" }] },
          modules: [{ name: "entry", srcPath: "./entry" }],
        }),
      );
      fs.writeFileSync(
        path.join(dir("sample"), "oh-package.json5"),
        JSON.stringify({ modelVersion: "6.0.0", dependencies: {} }),
      );
      fs.writeFileSync(
        path.join(dir("sample/entry/src/main"), "module.json5"),
        JSON.stringify({
          module: { name: "entry", type: "entry", deviceTypes: ["phone"] },
        }),
      );
      fs.copyFileSync(
        path.join(dir("sample"), "Example.ets"),
        path.join(dir("sample/entry/src/main/ets/pages"), "Example.ets"),
      );
      fs.writeFileSync(
        path.join(dir("sample"), "main_pages.json"),
        JSON.stringify({ src: 7 }),
      );
    }
    if (/^HOST-0[12]/.test(info.title))
      fs.writeFileSync(path.join(dir("sample"), "assistant.check"), "");
    const child = spawn(
      code,
      [
        "--user-data-dir=" + profile,
        "--extensions-dir=" + dir("extensions"),
        "--extensionDevelopmentPath=" + ext,
        ...(/^(HOST-|SCHEMA-)/.test(info.title)
          ? ["--extensionDevelopmentPath=" + path.resolve("probe")]
          : []),
        "--remote-debugging-port=0",
        "--skip-welcome",
        "--skip-release-notes",
        "--locale=en",
        dir("sample"),
      ],
      { windowsHide: true, stdio: ["ignore", "pipe", "pipe"] },
    );
    child.stdout.resume();
    let endpoint = "";
    child.stderr.on("data", (buf) => {
      const m = String(buf).match(/DevTools listening on (ws:\/\/\S+)/);
      if (m) endpoint = m[1];
    });
    let browser: Browser | undefined;
    try {
      await expect.poll(() => endpoint, { timeout: 65000 }).toBeTruthy();
      browser = await chromium.connectOverCDP(endpoint);
      const ctx = browser.contexts()[0];
      await expect
        .poll(() => ctx.pages().some((p) => p.url().includes("workbench")), {
          timeout: 65000,
        })
        .toBe(true);
      const page = ctx.pages().find((p) => p.url().includes("workbench"))!;
      await page.locator(".monaco-workbench").waitFor();
      await expect(
        page.getByRole("tab", {
          name: "HarmonyOS Developer Suite",
          exact: true,
        }),
      ).toBeVisible({ timeout: 20000 });
      if (
        !auth &&
        process.env.SUITE_VIDEO_DIR &&
        /^(UI-|KEY-|AUTH-|LIGHT-|CMD-01)/.test(info.title)
      ) {
        await widenAssistant(page);
      }
      const finish =
        !auth && process.env.RECORD === "1"
          ? await record(page, info)
          : undefined;
      try {
        await use(page);
      } finally {
        await finish?.();
      }
      if (!auth && info.status !== info.expectedStatus)
        await page
          .screenshot({ path: info.outputPath("failure.png"), timeout: 3000 })
          .catch(() => {});
    } finally {
      if (browser) {
        const session = await browser
          .newBrowserCDPSession()
          .catch(() => undefined);
        await session?.send("Browser.close").catch(() => {});
        await browser.close().catch(() => {});
      }
      if (child.exitCode === null)
        await Promise.race([
          new Promise((r) => child.once("exit", r)),
          new Promise((r) => setTimeout(r, 2500)),
        ]);
      if (child.exitCode === null) child.kill();
      cleanupAgents(path.join(root, "sample"));
    }
  },
});
