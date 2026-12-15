import { expect } from "@playwright/test";
import { signed, test, enabled } from "../support/AuthFixture";
if (enabled(["reuse"]))
  test(
    "SIGNED-CHAT-01 空白禁发与草稿换行",
    signed(
      "ready",
      async ({ s, create }) => {
        await create.click();
        const input = s.view.locator("textarea:visible");
        await expect(input).toHaveValue("");
        await input.fill("   ");
        await expect(s.button("发送消息")).toBeDisabled();
        await input.fill("本地草稿");
        await input.press("Shift+Enter");
        await input.pressSequentially("abc");
        await expect(input).toHaveValue("本地草稿\nabc");
        await expect(s.button("发送消息")).toBeEnabled();
        await input.fill("");
      },
      true,
    ),
  );
