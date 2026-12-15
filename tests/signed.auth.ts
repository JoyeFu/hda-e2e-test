import { record } from "./support/record";
import { widenAssistant } from "./support/wide";
import { deepseek } from "./support/deepseek";
import { test } from "./support/fixture";
import { expect } from "@playwright/test";
import { SuitePage } from "./support/SuitePage";
import fs from "node:fs";
import path from "node:path";
test(
  "SIGNED-01 " +
    ({
      models: "DeepSeek Flash 供应商与自定义模型回显",
      check: "登录状态检测",
      preview: "授权页只读预检",
      handoff: "授权地址传递",
      login: "登录验证",
      test: "登录后界面验证",
      reuse: "复用授权后验证插件界面",
      context: "真实编辑器添加聊天引用",
    }[process.env.SUITE_AUTH_MODE ?? ""] ?? "登录"),
  async ({ workbench: p }, info) => {
    const mode = process.env.SUITE_AUTH_MODE;
    if (!mode || !process.env.SUITE_LOGIN_PIPE)
      throw Error("请通过 npm run test:authenticated 启动");
    const s = new SuitePage(p);
    await s.tab.click();
    if (mode === "models") return deepseek(p, info);
    const welcome = s.button("华为账号登录");
    const create = s.button("新建会话");
    const missing = s.view
      .locator(".hbot-checkwarning-dialog")
      .filter({ hasText: "未配置模型" });
    const state = async () =>
      (await welcome.isVisible())
        ? "anonymous"
        : (await missing.isVisible())
          ? "setup"
          : (await s.view.locator(".agent-guide-grid").isVisible())
            ? "guide"
            : (await create.isEnabled({ timeout: 1000 }).catch(() => false))
              ? "ready"
              : "loading";
    await expect.poll(state, { timeout: 30000 }).not.toBe("loading");
    if ((await state()) === "anonymous") {
      if (mode === "context") throw Error("需要已登录测试配置");
      if (mode === "check" || mode === "reuse") {
        if (mode === "reuse") throw Error("未恢复登录态，未再次提交。");
        console.log("当前测试配置未登录。");
        return;
      }
      await welcome.click();
      const prompt = p.getByRole("dialog", {
        name: /open the external website/i,
      });
      if (
        (await prompt.isVisible().catch(() => false)) ||
        (await prompt.waitFor({ timeout: 5000 }).then(
          () => true,
          () => false,
        ))
      ) {
        const body = await prompt.innerText();
        if (
          !body.includes(
            "https://oauth-login.cloud.huawei.com/oauth2/v3/authorize",
          )
        )
          throw Error("授权域名不匹配，请核对配置");
        await prompt.getByRole("button", { name: "Open", exact: true }).click();
      }
      if (["handoff", "preview"].includes(mode)) {
        const marker = path.resolve(
          ".runtime/auth",
          process.env.SUITE_LOGIN_PIPE + ".ok",
        );
        await expect
          .poll(() => fs.existsSync(marker), { timeout: 50000 })
          .toBe(true);
        fs.unlinkSync(marker);
        return;
      }
      console.log(
        "等待登录。请按需在 Edge 完成确认，在插件中完成隐私协议或引导，最长 5 分钟。",
      );
      await expect
        .poll(state, { timeout: 300000, intervals: [500, 1000, 2000] })
        .toMatch(/^(setup|ready|guide)$/);
    }
    if (["handoff", "preview"].includes(mode))
      throw Error("已有登录态，未触发跳转。");
    await expect(welcome).toBeHidden();
    if (mode === "context" && (await missing.isVisible()))
      throw Error("需先配置模型");
    if (await missing.isVisible()) {
      await test.step("登录后未配置模型时验证向导与设置入口", async () => {
        await expect(s.view.locator(".agent-guide-grid")).toBeVisible();
        await missing.getByRole("button", { name: "去配置" }).click();
        const model = s.button("模型");
        await expect(model).toHaveClass(/active/);
        await expect(s.button("添加模型")).toBeVisible();
        await expect(s.button("自定义模型")).toBeVisible();
        console.log("已进入登录后向导，当前没有模型。模型配置入口可用。");
      });
      if (mode === "test" || mode === "reuse") {
        await test.step("检查关联应用与基础配置页，返回模型页", async () => {
          await s.button("关联应用").click();
          await expect(s.view.locator(".settings-app-info")).toBeVisible();
          await s.button("基础配置").click();
          await expect(s.button("基础配置")).toHaveClass(/active/);
          await s.button("模型").click();
          await expect(s.button("添加模型")).toBeVisible();
        });
      }
      console.log("未配置模型，未执行账号浮层、会话工具栏或日志菜单断言。");
      return;
    }
    const warning = s.view
      .locator(".hbot-checkwarning-dialog")
      .filter({ hasText: "DevEco" });
    const grid = s.view.locator(".agent-guide-grid");
    if (await grid.isVisible()) {
      await test.step("验证四个 Agent 入口并进入元服务生成", async () => {
        for (const n of ["一多适配", "元服务生成", "元服务转换", "三方鸿蒙化"])
          await expect(grid.getByText(n, { exact: true })).toBeVisible();
        if (await warning.isVisible())
          await warning.getByRole("button", { name: "关闭" }).click();
        await grid.getByText("元服务生成", { exact: true }).click();
      });
    }
    if (await warning.isVisible())
      await warning.getByRole("button", { name: "关闭" }).click();
    await expect(create).toBeEnabled({ timeout: 20000 });
    const capture = async () => {
      if (!process.env.SUITE_VIDEO_DIR) return;
      await widenAssistant(p);
      return record(p, info);
    };
    if (mode === "context") {
      await create.click();
      const finish = await capture();
      try {
        await p.keyboard.press("Control+p");
        await p
          .locator(".quick-input-widget input")
          .first()
          .fill("Example.ets");
        await expect(p.locator(".quick-input-list")).toContainText(
          "Example.ets",
        );
        await p.keyboard.press("Enter");
        const line = p.locator(".editor-instance .view-line").first();
        await expect(line).toContainText("exampleValue");
        for (const selection of [false, true]) {
          if (selection) await create.click();
          const frame = s.view.locator("body");
          const incoming = frame.evaluate(
            () =>
              new Promise<string>((resolve) => {
                const handler = (event: MessageEvent) => {
                  if (
                    event.data?.type === "addFileToInput" &&
                    typeof event.data.path === "string"
                  ) {
                    window.removeEventListener("message", handler);
                    resolve(
                      /^Example\.ets(:L\d+-L\d+)?$/.test(event.data.path)
                        ? event.data.path
                        : "other",
                    );
                  }
                };
                window.addEventListener("message", handler);
                setTimeout(() => {
                  window.removeEventListener("message", handler);
                  resolve("none");
                }, 8500);
              }),
          );
          await line.click({ position: { x: 30, y: 6 } });
          if (selection) await p.keyboard.press("Control+a");
          await line.click({ button: "right", position: { x: 30, y: 6 } });
          await p
            .getByRole("menuitem", {
              name: "Add to HarmonyOS Developer Suite chat",
              exact: true,
            })
            .click();
          const msg = await incoming;
          console.log("编辑器到 Webview", selection ? "选区" : "文件", msg);
          expect
            .soft(msg)
            .toBe(selection ? "Example.ets:L1-L3" : "Example.ets");
          await expect.soft
            .poll(
              async () =>
                frame.evaluate((el) => {
                  return (
                    (el as HTMLElement).innerText.includes("Example.ets") ||
                    [...el.querySelectorAll("textarea")].some((e) =>
                      e.value.includes("Example.ets"),
                    ) ||
                    [...el.querySelectorAll("[title],[aria-label]")].some((e) =>
                      [
                        e.getAttribute("title"),
                        e.getAttribute("aria-label"),
                      ].some((s) => s?.includes("Example.ets")),
                    )
                  );
                }),
              {
                timeout: 5000,
                message: selection ? "选区引用未展示" : "文件引用未展示",
              },
            )
            .toBe(true);
        }
      } finally {
        await finish?.();
      }
      return;
    }
    await s.button("登录").click();
    await expect(s.button("退出登录")).toBeVisible();
    await s.view.locator("textarea:visible").click();
    await expect(s.button("退出登录")).toBeHidden();
    console.log("插件已显示登录后账号菜单。");
    if (mode !== "test" && mode !== "reuse") return;
    const finish = await capture();
    try {
      await test.step("核对登录后的会话和设置入口", async () => {
        for (const n of ["新建会话", "插件设置", "会话记录", "重连agent"])
          await expect(s.button(n)).toBeEnabled();
      });
      await test.step("检查日志和导出菜单", async () => {
        await s.button("更多").click();
        for (const n of [/^基础日志/, /^ACP日志/, /^导出会话/])
          await expect(s.view.getByRole("button", { name: n })).toBeVisible();
        await s.view.locator("textarea:visible").click();
        await expect(
          s.view.getByRole("button", { name: /^导出会话/ }),
        ).toBeHidden();
      });
      await test.step("输入区空白、换行和四个业务模式选项", async () => {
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
      });
    } finally {
      await finish?.();
    }
    await test.step("模型配置重载及表单取消，不读取已保存的密钥", async () => {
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
    });
  },
);
