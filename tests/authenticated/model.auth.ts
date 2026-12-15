import { expect } from "@playwright/test";
import { signed, test, enabled } from "../support/AuthFixture";
import { deepseek } from "../support/deepseek";
if (enabled(["reuse"]))
  test(
    "SIGNED-MODEL-01 供应商与自定义模型列表",
    signed("ready", async ({ s }) => {
      await s.button("插件设置").click();
      await s.button("模型").click();
      await s.button("通过供应商添加").click();
      await expect(
        s.view.getByText("deepseek/deepseek-flash", { exact: true }),
      ).toBeVisible();
      await s.button("自定义模型").click();
      await expect(
        s.view.getByText("DeepSeek Flash E2E", { exact: true }),
      ).toBeVisible();
    }),
  );
if (enabled(["reuse"]))
  test(
    "SIGNED-MODEL-02 添加表单必填校验、密钥遮罩和取消",
    signed("ready", async ({ s }) => {
      await s.button("插件设置").click();
      await s.button("模型").click();
      await s.button("自定义模型").click();
      await s.button("添加模型").click();
      await s.button("自定义模型").click();
      await expect(s.button("保存")).toBeDisabled();
      await expect(s.view.getByPlaceholder("请输入 API Key")).toHaveAttribute(
        "type",
        "password",
      );
      await s.button("取消").click();
      await expect(
        s.view.getByText("DeepSeek Flash E2E", { exact: true }),
      ).toHaveCount(1);
    }),
  );
if (enabled(["models"]))
  test(
    "SIGNED-AI-01 双模型回显与新会话隔离",
    signed("model", async ({ p, info }) => deepseek(p, info)),
  );
