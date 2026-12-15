import { caseInfo } from "../support/caseInfo";
import { test } from "../support/fixture";
import { SuitePage } from "../support/SuitePage";
import { expect } from "@playwright/test";

test(
  "ENV-01 缺少 DevEco 时提供配置入口并可稍后配置",
  caseInfo(
    "P1",
    [50, 115],
    "检查打开设置、选择目录、稍后配置三个入口，选择稍后配置并确认提示关闭。",
  ),
  async ({ workbench: p }) => {
    const s = await SuitePage.open(p);
    const dialog = p.getByRole("dialog", { name: /DevEco Studio 路径未配置/ });
    for (const name of ["打开设置", "选择目录", "稍后配置"])
      await expect(dialog.getByRole("button", { name })).toBeVisible();
    await dialog.getByRole("button", { name: "稍后配置" }).click();
    await expect(dialog).toBeHidden();
    await s.ready();
  },
);
