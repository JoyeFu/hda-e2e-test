import { expect } from "@playwright/test";
import { signed, test, enabled } from "../support/AuthFixture";
if (enabled(["reuse"]))
  test(
    "SIGNED-SETTINGS-01 首次配置及关联应用和基础配置导航",
    signed("setup", async ({ s }) => {
      await s.button("关联应用").click();
      await expect(s.view.locator(".settings-app-info")).toBeVisible();
      await s.button("基础配置").click();
      await expect(s.button("基础配置")).toHaveClass(/active/);
      await s.button("模型").click();
      await expect(s.button("添加模型")).toBeVisible();
    }),
  );
