import { expect } from "@playwright/test";
import { signed, test, enabled } from "../support/AuthFixture";
import { deepseek } from "../support/deepseek";
async function customModels(s: import("../support/SuitePage").SuitePage) {
  await s.button("自定义模型").click();
  const list = s.view.locator(".modelstab-custom-models");
  await expect(
    list
      .locator("tbody tr")
      .first()
      .or(list.getByText("尚未配置自定义模型", { exact: true })),
  ).toBeVisible();
  return list.locator(".modelstab-custom-model-name");
}
if (enabled(["reuse"]))
  test(
    "SIGNED-MODEL-01 供应商与自定义模型列表",
    signed("ready", async ({ s }) => {
      await s.button("插件设置").click();
      await s.button("模型").click();
      await s.button("通过供应商添加").click();
      await expect(
        s.view
          .locator(".modelstab-groups")
          .or(s.view.getByText("尚未配置供应商", { exact: true })),
      ).toBeVisible();
      await customModels(s);
    }),
  );
if (enabled(["reuse"]))
  test(
    "SIGNED-MODEL-02 添加表单必填校验、密钥遮罩和取消",
    signed("ready", async ({ s }) => {
      await s.button("插件设置").click();
      await s.button("模型").click();
      const names = await customModels(s);
      const before = await names.allTextContents();
      await s.button("添加模型").click();
      await s.button("自定义模型").click();
      await expect(s.button("保存")).toBeDisabled();
      await expect(s.view.getByPlaceholder("请输入 API Key")).toHaveAttribute(
        "type",
        "password",
      );
      await s.button("取消").click();
      await expect(s.button("添加模型")).toBeVisible();
      await expect(await customModels(s)).toHaveText(before);
    }),
  );
if (enabled(["models"]))
  test(
    "SIGNED-AI-01 双模型回显与新会话隔离",
    signed("model", async ({ p, info }) => deepseek(p, info)),
  );
