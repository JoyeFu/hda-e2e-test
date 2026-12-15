import { widenAssistant } from "./wide";
import { expect, type Page, type TestInfo } from "@playwright/test";
import { SuitePage } from "./SuitePage";
import { record } from "./record";
import fs from "node:fs";
import path from "node:path";
import { randomInt } from "node:crypto";
export async function deepseek(p: Page, info: TestInfo) {
  const s = new SuitePage(p),
    v = s.view;
  const text = (value: string | RegExp) => v.getByText(value, { exact: true });
  const guide = text("元服务生成");
  const warn = v
    .locator(".hbot-checkwarning-dialog")
    .filter({ hasText: "DevEco" });
  const input = v.locator("textarea:visible");
  const models = v
    .locator("button.dropdown-select-trigger")
    .filter({ hasText: /DeepSeek/i });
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
  const provider = /^DeepSeek V.*Flash/i;
  const custom = "DeepSeek Flash E2E";
  const choose = async (name: RegExp | string) => {
    const nameRE =
      typeof name === "string"
        ? /^DeepSeek Flash E2E$/
        : /^DeepSeek\/DeepSeek V.*Flash/i;
    if (!nameRE.test((await models.innerText()).trim())) {
      await models.click();
      if (process.env.CHAT_VIDEO === "1") await p.waitForTimeout(950);
      await text(name).click();
    }
    await expect(models).toHaveText(nameRE);
  };
  const setPerm = async (name: string) => {
    if ((await permission.innerText()).trim() !== name) {
      await permission.click();
      await text(name).click();
      await expect(permission).toHaveText(name);
    }
  };
  await s.button("新建会话").click();
  await expect(input).toHaveValue("");
  await expect(v.locator(".message-chunk-text")).toHaveCount(0);
  await setPerm("手动审批");
  const finish =
    process.env.CHAT_VIDEO === "1"
      ? await record(p, info, await widenAssistant(p))
      : null;
  try {
    for (const [i, name] of [provider, custom].entries()) {
      if (i === 1) {
        await s.button("新建会话").click();
        await expect(v.locator(".message-chunk-text")).toHaveCount(0);
      }
      await choose(name);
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
    await choose(provider);
    await setPerm(initial);
  }
}
