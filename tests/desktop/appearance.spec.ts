import { caseInfo } from "../support/caseInfo";
import { test } from "../support/fixture";
import { SuitePage } from "../support/SuitePage";
import { expect } from "@playwright/test";

test(
  "LIGHT-01 浅色模式下关闭侧栏再用快捷键恢复",
  caseInfo(
    "P1",
    [10],
    "核对浅色主题，关闭侧栏后用快捷键恢复，检查登录入口没有重复。",
  ),
  async ({ workbench: p }) => {
    const s = await SuitePage.open(p);
    await expect(p.locator(".monaco-workbench")).toHaveClass(/\bvs\b/);
    await s.tab.click();
    await expect(s.button("华为账号登录")).toBeHidden();
    await p.keyboard.press("Control+Shift+a");
    await s.ready();
    await expect(s.button("登录")).toHaveCount(1);
  },
);
