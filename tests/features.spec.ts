import { test } from "./support/fixture";
import { SuitePage } from "./support/SuitePage";
import { expect, type Page } from "@playwright/test";

const menu = (p: Page) =>
  p.getByRole("menuitem", {
    name: "Add to HarmonyOS Developer Suite chat",
    exact: true,
  });
async function home(p: Page) {
  const s = new SuitePage(p);
  await s.tab.click();
  await s.ready();
  return s;
}
for (const [id, control] of [
  ["AUTH-01", "会话记录"],
  ["AUTH-02", "插件设置"],
]) {
  test(
    id + " 未登录访问" + control + "保持未登录界面",
    async ({ workbench: p }) => {
      const s = await home(p);
      await expect(s.button(control)).toBeEnabled();
      await s.button(control).click();
      await expect(s.button(control)).toBeFocused();
      await expect(s.view.getByRole("textbox")).toHaveCount(0);
      await expect(s.view.getByRole("dialog")).toHaveCount(0);
      await s.ready();
      await expect(s.button("新建会话")).toBeDisabled();
    },
  );
}
test("ENV-01 缺少 DevEco 时提供配置入口并可稍后配置", async ({
  workbench: p,
}) => {
  const s = await home(p);
  const dialog = p.getByRole("dialog", { name: /DevEco Studio 路径未配置/ });
  for (const name of ["打开设置", "选择目录", "稍后配置"])
    await expect(dialog.getByRole("button", { name })).toBeVisible();
  await dialog.getByRole("button", { name: "稍后配置" }).click();
  await expect(dialog).toBeHidden();
  await s.ready();
});
test("LIGHT-01 浅色模式下关闭侧栏再用快捷键恢复", async ({ workbench: p }) => {
  const s = await home(p);
  await expect(p.locator(".monaco-workbench")).toHaveClass(/\bvs\b/);
  await s.tab.click();
  await expect(s.button("华为账号登录")).toBeHidden();
  await p.keyboard.press("Control+Shift+a");
  await s.ready();
  await expect(s.button("登录")).toHaveCount(1);
});
test("CMD-01 通过命令面板打开助手", async ({ workbench: p }) => {
  await p.keyboard.press("F1");
  const input = p.locator(".quick-input-widget input").first();
  await input.fill(">HarmonyOS Developer Suite: Open Chat Panel");
  await expect(p.locator(".quick-input-list")).toContainText("Open Chat Panel");
  await p.keyboard.press("Enter");
  await new SuitePage(p).ready();
});
test("MENU-01 资源管理器右键菜单可用且取消后可打开文件", async ({
  workbench: p,
}) => {
  const file = p.getByText("Example.ets", { exact: true }).first();
  await file.click({ button: "right" });
  await expect(menu(p)).toBeEnabled();
  await p.keyboard.press("Escape");
  await expect(menu(p)).toBeHidden();
  await file.dblclick();
  await expect(p.locator(".editor-instance .view-lines").first()).toContainText(
    "exampleValue",
  );
});
test("MENU-02 编辑器无选区与有选区时各只有一个聊天入口", async ({
  workbench: p,
}) => {
  await p.getByText("Example.ets", { exact: true }).first().dblclick();
  const line = p.locator(".editor-instance .view-line").first();
  await expect(line).toContainText("exampleValue");
  for (const select of [false, true]) {
    await line.click({ position: { x: 30, y: 6 } });
    if (select) await p.keyboard.press("Control+a");
    await line.click({ button: "right", position: { x: 30, y: 6 } });
    await expect(menu(p)).toHaveCount(1);
    await expect(menu(p)).toBeEnabled();
    await p.keyboard.press("Escape");
    await expect(menu(p)).toBeHidden();
  }
});
test("LANG-01 同一工作区切换 ArkTS 和 JSON5 的语言模式", async ({
  workbench: p,
}) => {
  for (const [file, language] of [
    ["Example.ets", "ArkTS"],
    ["module.json5", "JSON5"],
  ]) {
    await p
      .locator(".explorer-viewlet")
      .getByText(file, { exact: true })
      .dblclick();
    await expect(
      p.locator(".statusbar").getByText(language, { exact: true }),
    ).toBeVisible();
  }
});
test("LANG-02 插入 ArkTS Entry 代码片段并撤销", async ({ workbench: p }) => {
  await p.getByText("Example.ets", { exact: true }).first().dblclick();
  await expect(
    p.locator(".statusbar").getByText("ArkTS", { exact: true }),
  ).toBeVisible();
  await p.keyboard.press("Control+End");
  await p.keyboard.press("F1");
  const input = p.locator(".quick-input-widget input").first();
  await input.fill(">Snippets: Insert Snippet");
  await expect(p.locator(".quick-input-list")).toContainText("Insert Snippet");
  await p.keyboard.press("Enter");
  await expect(input).toHaveValue("");
  await input.fill("Entry Component");
  await expect(p.locator(".quick-input-list")).toContainText(
    "Create entry component with build method",
  );
  await p.keyboard.press("Enter");
  const editor = p.locator(".editor-instance .view-lines").first();
  for (const part of ["@Entry", "@Component", "EntryComponent", "build()"])
    await expect(editor).toContainText(part);
  await p.keyboard.press("Escape");
  await p.keyboard.press("Control+z");
  await expect(editor).not.toContainText("@Entry");
  await expect(editor).toContainText("exampleValue");
});

test("MENU-03 终端右键显示聊天入口并可取消", async ({ workbench: p }) => {
  await p.keyboard.press("Control+`");
  const terminal = p.locator(".xterm-screen").first();
  await expect(terminal).toBeVisible({ timeout: 15000 });
  await terminal.click({ button: "right", position: { x: 100, y: 60 } });
  await expect(menu(p)).toBeVisible();
  await p.keyboard.press("Escape");
  await expect(menu(p)).toBeHidden();
});

test("CMD-02 命令面板查询 Agent 管理和日志命令后退出", async ({
  workbench: p,
}) => {
  await p.keyboard.press("F1");
  const input = p.locator(".quick-input-widget input").first();
  for (const name of [
    "Add Agent Configuration",
    "Remove Agent",
    "Restart Agent",
    "Open Current Run Log Folder",
    "Export Current Run Logs",
    "Set Agent Model",
    "Set Agent Mode",
    "Send Prompt",
    "Cancel Current Turn",
  ]) {
    await input.fill(">HarmonyOS Developer Suite: " + name);
    await expect(p.locator(".quick-input-list")).toContainText(name);
  }
  await p.keyboard.press("Escape");
  await expect(input).toBeHidden();
});
test("KEY-01 键盘导航打开更多菜单并用键盘切换焦点", async ({
  workbench: p,
}) => {
  const s = await home(p);
  await s.button("登录").focus();
  await p.keyboard.press("Tab");
  await expect(s.button("更多")).toBeFocused();
  await p.keyboard.press("Enter");
  await expect(s.view.getByRole("button", { name: /^基础日志/ })).toBeVisible();
  await p.keyboard.press("Tab");
  await expect(s.view.getByRole("button", { name: /^基础日志/ })).toBeFocused();
});
test("UI-04 重复快捷键不重复创建助手，空闲 Esc 保持登录界面", async ({
  workbench: p,
}) => {
  const s = await home(p);
  await p.keyboard.press("Control+Shift+a");
  await s.ready();
  await p.keyboard.press("Escape");
  await s.ready();
  await expect(p.locator("iframe.webview")).toHaveCount(1);
});
