import { expect } from "@playwright/test";
import { signed, test, enabled } from "../support/AuthFixture";
if (enabled(["reuse"]))
  test(
    "SIGNED-AGENT-01 首次向导四个入口和元服务生成",
    signed("guide", async ({ s }) => {
      const grid = s.view.locator(".agent-guide-grid");
      for (const n of ["一多适配", "元服务生成", "元服务转换", "三方鸿蒙化"])
        await expect(grid.getByText(n, { exact: true })).toBeVisible();

      await grid.getByText("元服务生成", { exact: true }).click();
      await expect(s.button("新建会话")).toBeEnabled({ timeout: 20000 });
    }),
  );
if (enabled(["reuse"]))
  test(
    "SIGNED-AGENT-02 四种业务模式可选",
    signed(
      "ready",
      async ({ s, create }) => {
        await create.click();
        const picker = s.view.getByTitle("Agent / 模式", { exact: true });
        await picker.click();
        for (const label of [
          "一多适配",
          "元服务生成",
          "元服务转换",
          /^三方库?鸿蒙化$/,
        ])
          await expect(
            s.view.getByText(label, { exact: true }).last(),
          ).toBeVisible();
        await picker.click();
      },
      true,
    ),
  );
