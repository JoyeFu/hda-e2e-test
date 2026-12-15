import { caseInfo } from "../support/caseInfo";
import { test } from "../support/fixture";
import { SuitePage } from "../support/SuitePage";
import { expect } from "@playwright/test";

test(
  "KEY-01 键盘导航打开更多菜单并用键盘切换焦点",
  caseInfo(
    "P1",
    [66],
    "登录按钮获得焦点，按 Tab 到更多，Enter 展开，Tab 移至基础日志。",
  ),
  async ({ workbench: p }) => {
    const s = await SuitePage.open(p);
    await s.button("登录").focus();
    await p.keyboard.press("Tab");
    await expect(s.button("更多")).toBeFocused();
    await p.keyboard.press("Enter");
    await expect(
      s.view.getByRole("button", { name: /^基础日志/ }),
    ).toBeVisible();
    await p.keyboard.press("Tab");
    await expect(
      s.view.getByRole("button", { name: /^基础日志/ }),
    ).toBeFocused();
  },
);
