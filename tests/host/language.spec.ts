import { caseInfo } from "../support/caseInfo";
import { test } from "../support/fixture";

import { expect } from "@playwright/test";

test(
  "LANG-01 同一工作区切换 ArkTS 和 JSON5 的语言模式",
  caseInfo(
    "P1",
    [62, 63],
    "依次打开 .ets 和 .json5 文件，读取状态栏中的语言标识。",
  ),
  async ({ workbench: p }) => {
    for (const [file, language] of [
      ["Example.ets", "ArkTS"],
      ["module.json5", "JSON5"],
    ]) {
      await p
        .locator(".explorer-viewlet")
        .getByText(file, { exact: true })
        .dblclick();
      await expect(
        p.locator(".statusbar").getByText(language, { exact: true }),
      ).toBeVisible();
    }
  },
);
test(
  "LANG-02 插入 ArkTS Entry 代码片段并撤销",
  caseInfo(
    "P1",
    [65],
    "插入 Entry 代码片段，核对四段关键文本，撤销后核对原有标记。",
  ),
  async ({ workbench: p }) => {
    await p.getByText("Example.ets", { exact: true }).first().dblclick();
    await expect(
      p.locator(".statusbar").getByText("ArkTS", { exact: true }),
    ).toBeVisible();
    await p.keyboard.press("Control+End");
    await p.keyboard.press("F1");
    const input = p.locator(".quick-input-widget input").first();
    await input.fill(">Snippets: Insert Snippet");
    await expect(p.locator(".quick-input-list")).toContainText(
      "Insert Snippet",
    );
    await p.keyboard.press("Enter");
    await expect(input).toHaveValue("");
    await input.fill("Entry Component");
    await expect(p.locator(".quick-input-list")).toContainText(
      "Create entry component with build method",
    );
    await p.keyboard.press("Enter");
    const editor = p.locator(".editor-instance .view-lines").first();
    for (const part of ["@Entry", "@Component", "EntryComponent", "build()"])
      await expect(editor).toContainText(part);
    await p.keyboard.press("Escape");
    await p.keyboard.press("Control+z");
    await expect(editor).not.toContainText("@Entry");
    await expect(editor).toContainText("exampleValue");
  },
);
