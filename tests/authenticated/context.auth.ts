import { expect } from "@playwright/test";
import { signed, test, enabled } from "../support/AuthFixture";
for (const selection of [false, true]) {
  if (enabled(["context"]))
    test(
      "SIGNED-" + (selection ? "CTX-02 选区引用" : "CTX-01 整文件引用"),
      signed(
        "ready",
        async ({ s, p, create }) => {
          await create.click();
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
        },
        true,
      ),
    );
}
