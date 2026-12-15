import { caseInfo } from "../support/caseInfo";
import { test } from "../support/fixture";
import { SuitePage } from "../support/SuitePage";
import { expect } from "@playwright/test";

test(
  "CMD-01 通过命令面板打开助手",
  caseInfo("P1", [10], "在命令面板搜索并执行 Open Chat Panel，确认助手就绪。"),
  async ({ workbench: p }) => {
    await p.keyboard.press("F1");
    const input = p.locator(".quick-input-widget input").first();
    await input.fill(">HarmonyOS Developer Suite: Open Chat Panel");
    await expect(p.locator(".quick-input-list")).toContainText(
      "Open Chat Panel",
    );
    await p.keyboard.press("Enter");
    await new SuitePage(p).ready();
  },
);
test(
  "CMD-02 命令面板查询 Agent 管理和日志命令后退出",
  caseInfo(
    "P1",
    [5, 6, 8, 9, 11, 12, 16, 17, 24],
    "逐个搜索九条 Agent、日志、模型和对话命令，验证搜索结果后退出，不执行命令。",
  ),
  async ({ workbench: p }) => {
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
  },
);
