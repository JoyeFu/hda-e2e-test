import { caseInfo } from "../support/caseInfo";
import { test } from "../support/fixture";
import { expect } from "@playwright/test";
import { SuitePage } from "../support/SuitePage";

test(
  "UI-01 侧栏打开未登录首页并显示会话工具栏",
  caseInfo(
    "P0",
    [10, 66],
    "标题和华为账号登录入口就绪，六个工具栏按钮可见，新建会话处于禁用状态。",
  ),
  async ({ workbench }) => {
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
  },
);
test(
  "UI-02 快捷键从工作台直接进入助手",
  caseInfo(
    "P1",
    [10, 33],
    "从工作台按 Ctrl+Shift+A，确认标题可见、登录按钮可用。",
  ),
  async ({ workbench }) => {
    const suite = new SuitePage(workbench);
    await workbench.keyboard.press("Control+Shift+a");
    await suite.ready();
  },
);
test(
  "UI-03 展开和关闭日志及导出菜单",
  caseInfo(
    "P1",
    [66],
    "三项菜单初始隐藏，点击更多后出现，点击标题后再次隐藏。未执行导出。",
  ),
  async ({ workbench }) => {
    const suite = new SuitePage(workbench);
    await suite.tab.click();
    await suite.ready();
    const items = [/^基础日志/, /^ACP日志/, /^导出会话/].map((name) =>
      suite.view.getByRole("button", { name }),
    );
    for (const item of items) await expect(item).toBeHidden();
    await suite.button("更多").click();
    for (const item of items) await expect(item).toBeVisible();
    if (process.env.RECORD === "1")
      await new Promise((r) => setTimeout(r, 2000));
    await suite.view
      .getByRole("heading", { name: "HarmonyOS开发者助手" })
      .click();
    for (const item of items) await expect(item).toBeHidden();
  },
);

test(
  "UI-04 重复快捷键不重复创建助手，空闲 Esc 保持登录界面",
  caseInfo("P1", [10], "重复打开并按 Esc，检查登录页和唯一的 Webview。"),
  async ({ workbench: p }) => {
    const s = await SuitePage.open(p);
    await p.keyboard.press("Control+Shift+a");
    await s.ready();
    await p.keyboard.press("Escape");
    await s.ready();
    await expect(p.locator("iframe.webview")).toHaveCount(1);
  },
);

test(
  "UI-05 关闭并重开侧栏后登录入口唯一且可用",
  caseInfo(
    "P1",
    [10, 66],
    "关闭侧栏后从活动栏重新进入，核对华为账号登录入口唯一、可见且可用。",
  ),
  async ({ workbench }) => {
    const suite = new SuitePage(workbench);
    await workbench.keyboard.press("Control+Shift+a");
    await suite.ready();
    const login = suite.button("华为账号登录");
    await workbench.keyboard.press("Control+b");
    await expect(workbench.locator(".part.sidebar")).toBeHidden();
    await expect(login).toBeHidden();
    await suite.tab.click();
    await suite.ready();
    await expect(login).toHaveCount(1);
    await expect(login).toBeVisible();
    await expect(login).toBeEnabled();
  },
);
