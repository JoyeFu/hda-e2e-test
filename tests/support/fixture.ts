import { widenAssistant } from "./wide";
import { record } from "./record";
import {
  test as base,
  expect,
  chromium,
  type Page,
  type Browser,
} from "@playwright/test";
import { spawn, execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import os from "node:os";

const code = process.env.CODE_EXE || path.resolve(".runtime/portable/Code.exe");
const ext =
  process.env.EXT_PATH ||
  path.join(
    os.homedir(),
    ".vscode/extensions/huaweideveloperserviceplatform.harmonyosdevassistantforvscode-0.2.5-win32-x64",
  );
export const test = base.extend<{ workbench: Page }>({
  workbench: async ({}, use, info) => {
    for (const file of [code, path.join(ext, "package.json")])
      if (!fs.existsSync(file)) throw Error("Missing: " + file);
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
    if (!auth || !fs.existsSync(path.join(profile, "User", "settings.json")))
      fs.writeFileSync(
        path.join(profile, "User", "settings.json"),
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
      execFileSync(
        "powershell.exe",
        [
          "-NoProfile",
          "-ExecutionPolicy",
          "Bypass",
          "-File",
          path.resolve("cleanup.ps1"),
          path.join(root, "sample"),
        ],
        { timeout: 15000 },
      );
    }
  },
});
