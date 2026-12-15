import { widenAssistant } from "./wide";
import { expect, type Page, type TestInfo } from "@playwright/test";
import { SuitePage } from "./SuitePage";
import { record } from "./record";
import fs from "node:fs";
import path from "node:path";
import { randomInt } from "node:crypto";

/** Provider Flash may show a catalog name or the raw model id. */
const providerFlash =
  /^(?:DeepSeek\/)?DeepSeek(?: V[\d.]*)? Flash(?:\s+\d+)?$|^deepseek(?:\/deepseek)?-flash$/i;

export async function deepseek(p: Page, info: TestInfo) {
  const s = new SuitePage(p),
    v = s.view;
  const text = (value: string | RegExp) => v.getByText(value, { exact: true });
  const guide = text("元服务生成");
  const warn = v
    .locator(".hbot-checkwarning-dialog")
    .filter({ hasText: "DevEco" });
  const input = v.locator("textarea:visible");
  const models = v.locator(
    ".model-dropdown-select button.dropdown-select-trigger",
  );
  await expect
    .poll(
      async () =>
        (await input.isVisible()) ||
        (await guide.first().isVisible()) ||
        (await s.button("华为账号登录").isVisible()),
      { timeout: 30000 },
    )
    .toBe(true);
  if (await s.button("华为账号登录").isVisible())
    throw Error("请先运行 npm run login");
  if (await warn.isVisible())
    await warn.getByRole("button", { name: "关闭" }).click();
  if (!(await input.isVisible()))
    await v
      .locator(".agent-guide-grid")
      .getByText("元服务生成", { exact: true })
      .click();
  await expect(input).toBeVisible({ timeout: 20000 });
  await expect(models).toBeVisible({ timeout: 15000 });
  const permission = v.getByTitle("权限控制模式", { exact: true });
  const initial = (await permission.innerText()).trim();
  const custom = "DeepSeek Flash E2E";
  const menu = v.locator(".dropdown-select-menu--model");
  const options = menu.locator(".dropdown-select-item-label");
  const openMenu = async () => {
    if (!(await menu.isVisible().catch(() => false))) await models.click();
    await expect(menu).toBeVisible();
    await expect.poll(async () => options.count()).toBeGreaterThan(0);
  };
  const choose = async (target: "provider" | "custom") => {
    const want =
      target === "custom" ? /^DeepSeek Flash E2E$/ : providerFlash;
    if (!want.test((await models.innerText()).trim())) {
      await openMenu();
      if (process.env.CHAT_VIDEO === "1") await p.waitForTimeout(950);
      const option =
        target === "custom"
          ? options.filter({ hasText: custom })
          : options.filter({ hasText: providerFlash });
      await expect(
        option.first(),
        target === "custom"
          ? "测试账号需要自定义模型 DeepSeek Flash E2E"
          : "测试账号缺少已启用的 DeepSeek Flash 供应商模型",
      ).toBeVisible();
      await option.first().click();
    }
    await expect(models).toHaveText(want);
  };
  const setPerm = async (name: string) => {
    if ((await permission.innerText()).trim() !== name) {
      await permission.click();
      await text(name).click();
      await expect(permission).toHaveText(name);
    }
  };
  // Session model list arrives after agent connect; reopen the menu so options refresh.
  await expect
    .poll(
      async () => {
        if (await menu.isVisible().catch(() => false)) await models.click();
        await openMenu();
        return (await options.allTextContents()).map((x) => x.trim());
      },
      { timeout: 60000, intervals: [500, 1000, 2000] },
    )
    .toEqual(expect.arrayContaining([expect.stringMatching(providerFlash)]));
  await expect(
    options.filter({ hasText: custom }),
    "测试账号需要自定义模型 DeepSeek Flash E2E",
  ).not.toHaveCount(0);
  await models.click();
  await s.button("新建会话").click();
  await expect(input).toHaveValue("");
  await expect(v.locator(".message-chunk-text")).toHaveCount(0);
  await setPerm("手动审批");
  const finish =
    process.env.CHAT_VIDEO === "1"
      ? await record(p, info, await widenAssistant(p))
      : null;
  try {
    for (const [i, target] of (["provider", "custom"] as const).entries()) {
      if (i === 1) {
        await s.button("新建会话").click();
        await expect(v.locator(".message-chunk-text")).toHaveCount(0);
      }
      await choose(target);
      await expect(permission).toHaveText("手动审批");
      const token = "PONG-" + randomInt(10000, 99999);
      await input.fill(
        "这是接口连通性测试。请不要调用工具、读取或修改文件，只回复 " +
          token +
          "。",
      );
      if (finish) await p.waitForTimeout(950);
      await s.button("发送消息").click();
      await expect(
        v
          .locator(".message-chunk-text .markdown-body p")
          .filter({ hasText: new RegExp("^" + token + "$") }),
      ).toBeVisible({ timeout: 60000 });
      await expect(s.button("新建会话")).toBeEnabled({ timeout: 20000 });
      console.log(i ? "自定义模型" : "供应商模型", "完成", token);
      if (finish) await p.waitForTimeout(2200);
    }
  } finally {
    if (finish) {
      await finish();
      const { recordings } = require("../../scripts/artifacts.cjs");
      fs.mkdirSync(recordings, { recursive: true });
      const out = path.join(recordings, "deepseek.mp4");
      fs.copyFileSync(info.outputPath(info.title.split(" ")[0] + ".mp4"), out);
    }
    await choose("provider");
    await setPerm(initial);
  }
}
