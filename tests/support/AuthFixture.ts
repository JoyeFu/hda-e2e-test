import { expect, type Page, type TestInfo } from "@playwright/test";
import { test } from "./fixture";
import { SuitePage } from "./SuitePage";
import { record } from "./record";
import { widenAssistant } from "./wide";
import fs from "node:fs";
import path from "node:path";

export const mode = process.env.SUITE_AUTH_MODE || "list";
async function session(s: SuitePage, p: Page) {
  const welcome = s.button("华为账号登录");
  const create = s.button("新建会话");
  const missing = s.view
    .locator(".hbot-checkwarning-dialog")
    .filter({ hasText: "未配置模型" });
  const state = async () =>
    (await welcome.isVisible())
      ? "anonymous"
      : (await missing.isVisible())
        ? "setup"
        : (await s.view.locator(".agent-guide-grid").isVisible())
          ? "guide"
          : (await create.isEnabled({ timeout: 1000 }).catch(() => false))
            ? "ready"
            : "loading";
  await expect.poll(state, { timeout: 30000 }).not.toBe("loading");
  if ((await state()) === "anonymous") {
    if (mode === "context") throw Error("需要已登录测试配置");
    if (mode === "check" || mode === "reuse") {
      if (mode === "reuse") throw Error("未恢复登录态，未再次提交。");
      console.log("当前测试配置未登录。");
      return false;
    }
    await welcome.click();
    const prompt = p.getByRole("dialog", {
      name: /open the external website/i,
    });
    if (
      (await prompt.isVisible().catch(() => false)) ||
      (await prompt.waitFor({ timeout: 5000 }).then(
        () => true,
        () => false,
      ))
    ) {
      const body = await prompt.innerText();
      if (
        !body.includes(
          "https://oauth-login.cloud.huawei.com/oauth2/v3/authorize",
        )
      )
        throw Error("授权域名不匹配，请核对配置");
      await prompt.getByRole("button", { name: "Open", exact: true }).click();
    }
    if (["handoff", "preview"].includes(mode)) {
      const marker = path.resolve(
        ".runtime/auth",
        process.env.SUITE_LOGIN_PIPE + ".ok",
      );
      await expect
        .poll(() => fs.existsSync(marker), { timeout: 50000 })
        .toBe(true);
      fs.unlinkSync(marker);
      return false;
    }
    console.log(
      "等待登录。请按需在 Edge 完成确认，在插件中完成隐私协议或引导，最长 5 分钟。",
    );
    await expect
      .poll(state, { timeout: 300000, intervals: [500, 1000, 2000] })
      .toMatch(/^(setup|ready|guide)$/);
  }
  if (["handoff", "preview"].includes(mode))
    throw Error("已有登录态，未触发跳转。");
  await expect(welcome).toBeHidden();

  return true;
}

type State = "ready" | "setup" | "guide" | "session" | "model";
type Context = {
  s: SuitePage;
  p: Page;
  info: TestInfo;
  create: ReturnType<SuitePage["button"]>;
};
export { test };
export const enabled = (modes: string[]) =>
  mode === "list" || modes.includes(mode);
export function signed(
  state: State,
  body: (ctx: Context) => Promise<void>,
  video = false,
) {
  return async ({ workbench: p }: { workbench: Page }, info: TestInfo) => {
    if (!process.env.SUITE_LOGIN_PIPE || mode === "list")
      throw Error("请通过 auth/start.cjs 运行");
    const s = new SuitePage(p);
    await s.tab.click();
    const create = s.button("新建会话");
    const ctx = { s, p, info, create };
    if (video || state === "model")
      info.annotations.push({ type: "safeVideo" });
    if (state === "model") return body(ctx);
    if (!(await session(s, p))) return;
    const missing = s.view
      .locator(".hbot-checkwarning-dialog")
      .filter({ hasText: "未配置模型" });
    if (await missing.isVisible()) {
      if (mode === "context") throw Error("需先配置模型");
      test.skip(state !== "setup" && state !== "session", "未配置模型");
      await expect(s.view.locator(".agent-guide-grid")).toBeVisible();
      await missing.getByRole("button", { name: "去配置" }).click();
      await expect(s.button("模型")).toHaveClass(/active/);
      await expect(s.button("添加模型")).toBeVisible();
      await expect(s.button("自定义模型")).toBeVisible();
      if (state === "session") return;
      return body(ctx);
    }
    test.skip(state === "setup", "已有模型，无首次配置提示");
    const warning = s.view
      .locator(".hbot-checkwarning-dialog")
      .filter({ hasText: "DevEco" });
    const grid = s.view.locator(".agent-guide-grid");
    const guide = await grid.isVisible();
    if (await warning.isVisible())
      await warning.getByRole("button", { name: "关闭" }).click();
    if (state === "guide") {
      test.skip(!guide, "未出现首次向导");
      return body(ctx);
    }
    if (guide) await grid.getByText("元服务生成", { exact: true }).click();
    if (await warning.isVisible())
      await warning.getByRole("button", { name: "关闭" }).click();
    await expect(create).toBeEnabled({ timeout: 20000 });
    let finish: (() => Promise<void>) | undefined;
    if (video && process.env.SUITE_VIDEO_DIR) {
      await widenAssistant(p);
      finish = await record(p, info);
    }
    let completed = false;
    try {
      await body(ctx);
      completed = true;
    } finally {
      if (
        finish &&
        process.env.SUITE_VIDEO_DIR &&
        (!completed || info.errors.length)
      ) {
        const filename = info.title.split(" ")[0] + "-failure.png";
        await p
          .screenshot({
            path: path.join(process.env.SUITE_VIDEO_DIR, filename),
            timeout: 3000,
          })
          .catch(() => console.warn("未能保存失败截图", filename));
      }
      await finish?.();
    }
  };
}
