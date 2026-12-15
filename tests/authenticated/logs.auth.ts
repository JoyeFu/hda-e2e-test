import { expect } from "@playwright/test";
import { signed, test, enabled } from "../support/AuthFixture";
if (enabled(["reuse"]))
  test(
    "SIGNED-LOGS-01 日志和导出菜单展开与收起",
    signed(
      "ready",
      async ({ s }) => {
        await s.button("更多").click();
        for (const n of [/^基础日志/, /^ACP日志/, /^导出会话/])
          await expect(s.view.getByRole("button", { name: n })).toBeVisible();
        await s.view.locator("textarea:visible").click();
        await expect(
          s.view.getByRole("button", { name: /^导出会话/ }),
        ).toBeHidden();
      },
      true,
    ),
  );
