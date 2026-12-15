import { caseInfo } from "../support/caseInfo";
import { test } from "../support/fixture";

import { expect, type Page } from "@playwright/test";

const menu = (p: Page) =>
  p.getByRole("menuitem", {
    name: "Add to HarmonyOS Developer Suite chat",
    exact: true,
  });

test(
  "MENU-01 资源管理器右键菜单可用且取消后可打开文件",
  caseInfo(
    "P1",
    [23, 29],
    "在资源管理器右键 .ets 文件，检查添加到聊天入口，取消后打开文件。",
  ),
  async ({ workbench: p }) => {
    const file = p.getByText("Example.ets", { exact: true }).first();
    await file.click({ button: "right" });
    await expect(menu(p)).toBeEnabled();
    await p.keyboard.press("Escape");
    await expect(menu(p)).toBeHidden();
    await file.dblclick();
    await expect(
      p.locator(".editor-instance .view-lines").first(),
    ).toContainText("exampleValue");
  },
);
test(
  "MENU-02 编辑器无选区与有选区时各只有一个聊天入口",
  caseInfo(
    "P1",
    [21, 22, 30, 31],
    "分别在无选区、全选两种状态下右键，检查只有一个可用入口。未发送编辑器内容。",
  ),
  async ({ workbench: p }) => {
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
  },
);
test(
  "MENU-03 终端右键显示聊天入口并可取消",
  caseInfo(
    "P1",
    [20, 32],
    "打开独立终端，右键检查聊天入口并取消。未发送终端内容。",
  ),
  async ({ workbench: p }) => {
    await p.keyboard.press("Control+`");
    const terminal = p.locator(".xterm-screen").first();
    await expect(terminal).toBeVisible({ timeout: 15000 });
    await terminal.click({ button: "right", position: { x: 100, y: 60 } });
    await expect(menu(p)).toBeVisible();
    await p.keyboard.press("Escape");
    await expect(menu(p)).toBeHidden();
  },
);
