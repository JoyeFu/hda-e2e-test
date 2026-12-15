const fs = require("node:fs");
const baseline = fs
  .readFileSync(require("../scripts/extension.cjs").inventory, "utf8")
  .trim()
  .split(/\r?\n/)
  .slice(1)
  .map((x) => x.split('","').slice(1, 3));
const cases = fs
  .readFileSync("data/scenarios.psv", "utf8")
  .trim()
  .split(/\r?\n/)
  .slice(1);
const csv = (file, rows) =>
  fs.writeFileSync(
    file,
    "\ufeff" +
      rows
        .map((row) =>
          row.map((x) => '"' + String(x).replaceAll('"', '""') + '"').join(","),
        )
        .join("\r\n"),
  );
const matrix = baseline.map(() => []);
const planned = [
  [
    "用例编号",
    "优先级",
    "对应清单",
    "场景",
    "前置条件",
    "操作步骤",
    "预期结果",
    "执行状态",
    "实际结果与证据",
  ],
];
const known = new Set();
for (const line of cases) {
  const [id, p, seq, pre, action, expected, recover, outcome] = line.split("|");
  if (line.split("|").length !== 8 || !id || !outcome || known.has(id))
    throw Error(line);
  known.add(id);
  const ids = seq.split(" ").map(Number);
  for (const n of ids) {
    if (!matrix[n - 1]) throw Error(id + " 清单序号无效 " + n);
    matrix[n - 1].push(id);
  }
  const variants =
    id === "BIZ-02"
      ? ["微信", "支付宝", "Taro"]
      : id === "BIZ-04"
        ? ["ArkTS", "Flutter", "RN", "H5"]
        : id === "LSP-04"
          ? ids.map((n) => baseline[n - 1][1])
          : [""];
  for (const [i, v] of variants.entries()) {
    const target = id === "LSP-04" ? [ids[i]] : ids;
    const common = [p, target.map((n) => baseline[n - 1][1]).join(" / ")];
    const variant = id + (v ? "-" + (i + 1) : "");
    const setup = v ? v + " · " + pre : pre;
    planned.push([
      variant + "-A",
      ...common,
      "正常流程",
      setup,
      action,
      expected,
      "待业务验收",
      "",
    ]);
    planned.push([
      variant + "-B",
      ...common,
      "异常或恢复",
      setup,
      "先准备上一行所需状态，再执行以下操作。" + recover,
      outcome,
      "待业务验收",
      "",
    ]);
  }
}
const { links, automated } = collectCases(baseline);
const trace = [
  [
    "静态检查",
    "类别",
    "标识",
    "关联业务场景组",
    "宿主或入口检查（不证明完整功能）",
  ],
];
for (const [i, row] of baseline.entries()) {
  if (!matrix[i].length) throw Error("缺少映射 " + (i + 1));
  const parts = links[i + 1] || [];
  trace.push([
    "DECL-" + String(i + 1).padStart(3, "0"),
    ...row,
    matrix[i].join(" "),
    parts.join(" ").trim(),
  ]);
}
function collectCases(baseline) {
  const links = {},
    seen = new Set(),
    automated = [["编号", "优先级", "名称", "清单序号", "报告说明", "文件"]];
  function visit(suite) {
    for (const spec of suite.specs) {
      const [id, ...title] = spec.title.split(" ");
      const attrs = Object.fromEntries(
        spec.tests[0].annotations.map((a) => [a.type, a.description]),
      );
      const refs = JSON.parse(attrs.coverage || "[]");
      if (
        !/^[A-Z]+-\d{2,}$/.test(id) ||
        !title.join(" ").trim() ||
        seen.has(id) ||
        !/^P[012]$/.test(attrs.priority) ||
        !attrs.description?.trim() ||
        !Array.isArray(refs) ||
        !refs.length
      )
        throw Error("用例重复或元数据无效 " + spec.title);
      seen.add(id);
      const numbers = new Set();
      for (const ref of refs) {
        if (Number.isInteger(ref) && baseline[ref - 1]) numbers.add(ref);
        else if (["命令", "设置"].includes(ref))
          baseline.forEach(([kind, name], i) => {
            if (kind === ref && name.startsWith("harmonybot."))
              numbers.add(i + 1);
          });
        else throw Error(id + " 无效清单序号 " + ref);
      }
      if (!numbers.size) throw Error(id + " 未关联清单");
      for (const n of numbers) (links[n] ??= []).push(id);
      automated.push([
        id,
        attrs.priority,
        title.join(" "),
        [...numbers].join(" "),
        attrs.description,
        spec.file.replaceAll("\\", "/"),
      ]);
    }
    for (const child of suite.suites || []) visit(child);
  }
  for (const LSP_ONLY of ["0", "1"]) {
    const json = require("node:child_process").execFileSync(
      process.execPath,
      [
        require.resolve("@playwright/test/cli"),
        "test",
        "--list",
        "--reporter=json",
      ],
      { encoding: "utf8", env: { ...process.env, LSP_ONLY } },
    );
    for (const suite of JSON.parse(json).suites) visit(suite);
  }
  return { links, automated };
}

const planFile = "docs/业务验收用例.csv";
if (fs.existsSync(planFile)) {
  const [header, ...history] = require("csv-parse/sync").parse(
    fs.readFileSync(planFile),
    { bom: true },
  );
  if (JSON.stringify(header) !== JSON.stringify(planned[0]))
    throw Error("验收表头变化，请先备份并核对");
  const current = new Map(planned.slice(1).map((row) => [row[0], row]));
  const previous = new Set();
  for (const row of history) {
    const id = row[0];
    if (previous.has(id)) throw Error("验收表编号重复 " + id);
    previous.add(id);
    if (row[7] === "待业务验收" && !row[8]) continue;
    const target = current.get(id);
    if (!target)
      throw Error("请先归档已移除用例的结果并清空该行状态和证据 " + id);
    target[7] = row[7];
    target[8] = row[8];
    if (target.slice(1, 7).some((v, i) => v !== row[i + 1])) {
      target[7] = "待复核";
      target[8] = "原状态 " + row[7] + " " + row[8];
    }
  }
}
csv(planFile, planned);
csv("docs/覆盖映射.csv", trace);
csv("docs/自动化用例.csv", automated);
console.log(
  "业务场景",
  cases.length,
  "验收",
  planned.length - 1,
  "自动化",
  automated.length - 1,
  "清单",
  trace.length - 1,
);
