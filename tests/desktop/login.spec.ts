import { caseInfo } from "../support/caseInfo";
import { test } from "../support/fixture";
import { SuitePage } from "../support/SuitePage";
import { expect } from "@playwright/test";

for (const [id, control, metadata] of [
  [
    "AUTH-01",
    "会话记录",
    caseInfo(
      "P0",
      [4],
      "点击会话记录后检查焦点、登录页、禁用状态和助手内对话框、输入框数量。未验证服务端权限。",
    ),
  ],
  [
    "AUTH-02",
    "插件设置",
    caseInfo(
      "P1",
      [26],
      "点击设置后检查焦点、登录页、禁用状态和助手内对话框、输入框数量。未验证登录后设置。",
    ),
  ],
] as const) {
  test(
    id + " 未登录访问" + control + "保持未登录界面",
    metadata,
    async ({ workbench: p }) => {
      const s = await SuitePage.open(p);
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
