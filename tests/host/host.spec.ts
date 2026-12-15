import { caseInfo } from "../support/caseInfo";
import { test } from "../support/fixture";
import { expect } from "@playwright/test";
import fs from "node:fs";
for (const [code, title, metadata] of [
  [
    "HOST-01",
    "助手命令注册",
    caseInfo(
      "P0",
      ["命令"],
      "独立观察扩展激活插件，轮询注册命令，逐项比对清单中的 27 个助手命令。",
    ),
  ],
  [
    "HOST-02",
    "助手配置默认值",
    caseInfo(
      "P1",
      ["设置"],
      "通过 VS Code 配置服务核对 15 个助手配置的默认值。",
    ),
  ],
  [
    "SCHEMA-01",
    "页面路由诊断与修复",
    caseInfo("P1", [58], "验证页面路由数组诊断及修复。"),
  ],
] as const)
  test(code + " " + title, metadata, async ({ workbench }, info) => {
    const read = async (name: string) => {
      const file = info.outputPath("runtime", name + ".json");
      const problem = info.outputPath("runtime", "problem.json");
      await expect
        .poll(() => fs.existsSync(problem) || fs.existsSync(file), {
          timeout: 35000,
        })
        .toBe(true);
      if (fs.existsSync(problem)) throw Error(fs.readFileSync(problem, "utf8"));
      await info.attach(name, { path: file, contentType: "application/json" });
      return JSON.parse(fs.readFileSync(file, "utf8"));
    };
    const host = await read("host");
    expect(host.active).toBe(true);
    expect(host.version).toBe(require("../../scripts/extension.cjs").target().version);
    const entries = fs
      .readFileSync(require("../../scripts/extension.cjs").inventory, "utf8")
      .split(/\r?\n/)
      .map((x) => x.split('","'));
    for (const [, kind, id] of entries) {
      if (!id?.startsWith("harmonybot.")) continue;
      if (code === "HOST-01" && kind === "命令")
        await test.step("命令 " + id, async () => {
          expect.soft(host.commands).toContain(id);
        });
      if (code === "HOST-02" && kind === "设置")
        await test.step("配置 " + id, async () => {
          expect.soft(host.defaults[id], id).toBe(true);
        });
    }
    if (process.env.LSP_ONLY !== "1") return;
    const schema = await read("schema");
    expect(schema.before).toMatch(/array/i);
    expect(JSON.parse(schema.after)).toEqual({ src: ["pages/Index"] });
    await expect(
      workbench.locator(".editor-instance .view-lines").first(),
    ).toContainText("pages/Index");
  });
test(
  "HOST-03 ArkTS 定义、引用、符号、重命名、悬停与诊断恢复",
  caseInfo("P1", [62], "验证 ArkTS 语言服务与诊断恢复。"),
  async ({ workbench }, info) => {
    test.setTimeout(160000);
    const file = info.outputPath("runtime", "language.json");
    const problem = info.outputPath("runtime", "problem.json");
    await expect
      .poll(() => fs.existsSync(file) || fs.existsSync(problem), {
        timeout: 120000,
      })
      .toBe(true);
    if (fs.existsSync(problem)) throw Error("观察扩展执行失败");
    await info.attach("language", {
      path: file,
      contentType: "application/json",
    });
    const result = JSON.parse(fs.readFileSync(file, "utf8"));
    console.log("ArkTS", JSON.stringify(result));
    expect.soft(result.definition).toContainEqual({ line: 0, local: true });
    expect.soft(result.references).toContain(1);
    expect.soft(result.symbols).toContain("exampleValue");
    expect.soft(result.rename).toEqual(
      expect.arrayContaining([
        [0, "verifiedExample"],
        [1, "verifiedExample"],
      ]),
    );
    expect.soft(result.hover).toBe(true);
    expect.soft(result.syntax.count).toBeGreaterThan(0);
    expect.soft(result.syntax.after).toBe(0);
    expect.soft(result.syntax.restored).toBe(true);
    expect.soft(result.diagnostics.count).toBeGreaterThan(0);
    expect.soft(result.diagnostics.after).toBe(0);
    expect.soft(result.diagnostics.restored).toBe(true);
  },
);

test(
  "HOST-04 逐个按注册名插入全部 ArkTS 片段并还原工程",
  caseInfo("P1", [65], "逐个插入注册的 ArkTS 片段并还原。"),
  async ({ workbench }, info) => {
    test.setTimeout(155000);
    const file = info.outputPath("runtime", "snippets.json");
    const problem = info.outputPath("runtime", "problem.json");
    await expect
      .poll(() => fs.existsSync(file) || fs.existsSync(problem), {
        timeout: 110000,
      })
      .toBe(true);
    if (fs.existsSync(problem)) throw Error(fs.readFileSync(problem, "utf8"));
    await info.attach("snippets", {
      path: file,
      contentType: "application/json",
    });
    const data = JSON.parse(fs.readFileSync(file, "utf8"));
    expect(data.restored).toBe(true);
    expect(data.results).toHaveLength(42);
    for (const r of data.results)
      await test.step(r.name, async () => {
        expect.soft(r.expanded, r.name).toBe(true);
        expect.soft(r.unresolved, r.name).toBe(false);
        expect.soft(r.missing, r.name).toHaveLength(0);
      });
  },
);
