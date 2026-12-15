import { expect } from "@playwright/test";
import { signed, test, enabled } from "../support/AuthFixture";
if (enabled(["reuse"]))
  test(
    "SIGNED-SESSION-01 工具栏与新建空会话",
    signed(
      "ready",
      async ({ s, create }) => {
        for (const n of ["新建会话", "插件设置", "会话记录", "重连agent"])
          await expect(s.button(n)).toBeEnabled();

        await create.click();
        await expect(s.view.locator("textarea:visible")).toHaveValue("");
      },
      true,
    ),
  );
