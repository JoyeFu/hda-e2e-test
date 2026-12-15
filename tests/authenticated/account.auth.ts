import { expect } from "@playwright/test";
import { signed, test, enabled } from "../support/AuthFixture";

async function menu(s: import("../support/SuitePage").SuitePage) {
  await s.button("登录").click();
  await expect(s.button("退出登录")).toBeVisible();
  await s.view.locator("textarea:visible").click();
  await expect(s.button("退出登录")).toBeHidden();
  console.log("插件已显示登录后账号菜单。");
}
if (enabled(["login", "check", "handoff", "preview"]))
  test(
    "SIGNED-LOGIN-01 登录及状态检查",
    signed("session", async ({ s }) => menu(s)),
  );
if (enabled(["reuse"]))
  test(
    "SIGNED-ACCOUNT-01 账号菜单展开与收起",
    signed("ready", async ({ s }) => menu(s)),
  );
