import { test } from "./support/fixture";
import { expect } from "@playwright/test";
import { SuitePage } from "./support/SuitePage";

test("UI-01 侧栏打开未登录首页并显示会话工具栏", async ({ workbench }) => {
  const suite = new SuitePage(workbench);
  await suite.tab.click();
  await suite.ready();
  for (const name of [
    "新建会话",
    "会话记录",
    "重连agent",
    "插件设置",
    "登录",
    "更多",
  ])
    await expect(suite.button(name)).toBeVisible();
  await expect(suite.button("新建会话")).toBeDisabled();
});
test("UI-02 快捷键从工作台直接进入助手", async ({ workbench }) => {
  const suite = new SuitePage(workbench);
  await workbench.keyboard.press("Control+Shift+a");
  await suite.ready();
});
test("UI-03 展开和关闭日志及导出菜单", async ({ workbench }) => {
  const suite = new SuitePage(workbench);
  await suite.tab.click();
  await suite.ready();
  const items = [/^基础日志/, /^ACP日志/, /^导出会话/].map((name) =>
    suite.view.getByRole("button", { name }),
  );
  for (const item of items) await expect(item).toBeHidden();
  await suite.button("更多").click();
  for (const item of items) await expect(item).toBeVisible();
  if (process.env.RECORD === "1") await new Promise((r) => setTimeout(r, 2000));
  await suite.view
    .getByRole("heading", { name: "HarmonyOS开发者助手" })
    .click();
  for (const item of items) await expect(item).toBeHidden();
});
