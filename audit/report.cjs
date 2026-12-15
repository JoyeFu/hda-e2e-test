const outputs = require("../scripts/artifacts.cjs");
outputs.prepare();
const fs = require("fs"),
  path = require("path");
const read = (f) =>
  fs
    .readFileSync(f, "utf8")
    .replace(/^\uFEFF/, "")
    .trim();
const readLog = (name) => {
  const file = outputs.auditLogs + "/" + name + ".log";
  return read(fs.existsSync(file) ? file : "audit/" + name + ".log");
};
const json = (f) => JSON.parse(read(f));
const desktop = json(outputs.audit + "/desktop-final.json"),
  web = json(outputs.audit + "/web-results.json"),
  wire = json(outputs.audit + "/protocol.json");
const cases = read("data/scenarios.psv")
  .split(/\r?\n/)
  .slice(1)
  .map((l) => l.split("|"));
const extra = read("audit/extra.psv")
  .split(/\r?\n/)
  .slice(1)
  .map((l) => l.split("|"));
const base = read(require("../scripts/extension.cjs").inventory)
  .split(/\r?\n/)
  .slice(1)
  .map((x) => x.split('","').slice(1, 3));
const plan = require("csv-parse/sync")
  .parse(read("docs/业务验收用例.csv"))
  .slice(1);
for (const arr of [cases, extra, plan])
  for (let i = arr.length - 1; i >= 0; i--)
    if (/^(LSP-|EXT-(0[5-9]|1[0-6])$)/.test(arr[i][0])) arr.splice(i, 1);
for (const row of plan)
  row[2] = [
    ...new Set(row[2].split(" / ").filter((n) => !n.startsWith("arkts."))),
  ].join(" / ");
const out = outputs.auditReport;
fs.mkdirSync(out, { recursive: true });
const csv = (name, rows) =>
  fs.writeFileSync(
    out + "/" + name + ".csv",
    "\ufeff" +
      rows
        .map((r) =>
          r
            .map((v) => '"' + String(v ?? "").replaceAll('"', '""') + '"')
            .join(","),
        )
        .join("\r\n"),
  );
const issues = {
  "HOST-01":
    "声明中存在 harmonybot.addToChat，工程激活后约 10.5 秒内未检测到注册。四个特定来源命令均存在，需确认兼容入口是否应保留。",
  "HOST-03":
    "测试样本在第 3 行分别插入类型错误与语法错误并保存。检查 8.4 秒内的错误级诊断和修复，不代表正式工程的语言服务结果。",
  "CTX-LIVE":
    "选区与整文件分别右键添加，核对 Webview 收到的路径和 5 秒内输入区展示。没有向真实模型发送文件。",
  W15: "注入中文文件路径，收到大小查询后回传字节数，5 秒未看到文件名。",
  W50: "先填草稿再注入 Example.ets，大小查询含文件路径，实际入队载荷 fileRefs 为空。需要在真实 Agent 边界再次核对。",
  W39: "先实际点击创建副本，按返回的 tabId 回传分叉错误，页面未显示预期的错误文字。需核对宿主侧是否另行通知。",
  W72: "缺少协议的 URL 仍触发 saveCustomModel。当前仅断言前端拦截，不能判定宿主也会保存。需确认校验责任。",
};
const results = [];
const specs = desktop.suites
  .flatMap((x) => x.specs)
  .filter((s) => !/(?:LANG-0[12]|HOST-0[34]|ENV-01|SCHEMA-01)/.test(s.title));
const artifacts = {};
for (const s of specs) {
  const r = s.tests[0].results.at(-1);
  for (const a of r.attachments)
    if (a.name === "host" && fs.existsSync(a.path))
      artifacts[a.name] = json(a.path);
  const id = s.title.split(" ")[0];
  results.push([
    id,
    "VS Code",
    r.status === "passed" ? "通过" : r.status === "failed" ? "失败" : r.status,
    s.title.slice(id.length + 1),
    r.status === "passed" ? "" : issues[id] || "查看 Playwright 报告",
    s.file,
  ]);
}
if (artifacts.host) {
  artifacts.host.commands = artifacts.host.commands.filter((id) =>
    id.startsWith("harmonybot."),
  );
  artifacts.host.defaults = Object.fromEntries(
    Object.entries(artifacts.host.defaults).filter(([id]) =>
      id.startsWith("harmonybot."),
    ),
  );
}
if (!artifacts.host)
  throw Error("宿主证据不完整，请检查对应 Playwright 运行结果");
fs.writeFileSync(out + "/host.json", JSON.stringify(artifacts, null, 2));
for (const [id, file, name] of [
  ["AUTH-LIVE", "reuse4", "复用登录态后的向导、账号、输入、模式和模型页"],
  ["CTX-LIVE", "context2", "编辑器文件与选区添加到聊天"],
]) {
  const log = readLog(file);
  const line = log.split(/\r?\n/).find((x) => x.startsWith("AUTH_RESULTS "));
  if (line) {
    const { rows } = JSON.parse(line.slice("AUTH_RESULTS ".length));
    for (const row of rows)
      results.push([
        row.id,
        "登录态",
        row.status === "passed"
          ? "通过"
          : row.status === "skipped"
            ? "跳过"
            : "失败",
        row.name,
        row.reason ||
          (row.id.startsWith("SIGNED-CTX-")
            ? issues["CTX-LIVE"] +
              " " +
              log
                .split(/\r?\n/)
                .filter((l) =>
                  l.startsWith(
                    "编辑器到 Webview " +
                      (row.id.endsWith("01") ? "文件" : "选区"),
                  ),
                )
                .join(" / ")
            : "未使用真实模型生成内容。"),
        "tests/authenticated/" + row.file,
      ]);
    continue;
  }
  results.push([
    id,
    "登录态",
    /\d+ failed/.test(log)
      ? "失败"
      : /\d+ passed/.test(log)
        ? "通过"
        : "未完成",
    name,
    id === "CTX-LIVE"
      ? issues[id] +
        " " +
        log
          .split(/\r?\n/)
          .filter((l) => l.startsWith("编辑器到 Webview "))
          .join(" / ")
      : "未使用真实模型生成内容。",
    "tests/authenticated/（历史汇总）",
  ]);
}
for (const w of web)
  results.push([
    w.id,
    "离线界面",
    w.pass ? "通过" : "失败",
    w.name,
    w.pass ? "关联场景 " + w.group : issues[w.id] || "核对断言与测试数据",
    "audit/web.cjs",
  ]);
const directions = {
  webviewToHost: "界面 → 宿主",
  hostToWebview: "宿主 → 界面",
  hostToCore: "宿主 → 核心",
  coreToHost: "核心 → 宿主",
};
const events = [];
for (const [d, items] of Object.entries(wire)) {
  const k =
    d === "webviewToHost" ? "sent" : d === "hostToWebview" ? "injected" : "";
  for (const [n, fields] of Object.entries(items)) {
    const hits = k ? web.filter((w) => w[k]?.includes(n)) : [];
    const status = !k
      ? "未测核心链路"
      : hits.length
        ? k === "sent"
          ? "捕获请求"
          : "注入事件"
        : "未触及";
    events.push([
      directions[d],
      n,
      status,
      hits.map((t) => t.id + (t.pass ? "" : "*")).join(" "),
      fields.join(" | "),
    ]);
  }
}
const groups = cases.map(([id, prio, seq, pre, action, exp, err, restore]) => {
  const hits = web.filter((w) => w.group === id);
  return [
    id,
    prio,
    action,
    hits.map((t) => t.id + (t.pass ? "" : "*")).join(" ") || "无",
    pre,
    exp,
    err,
    restore,
  ];
});
const commands = base
  .filter((x) => x[0] === "命令" && x[1].startsWith("harmonybot."))
  .map((x) => x[1]);
const names = [...new Set([...commands, ...artifacts.host.commands])];
const commandsTable = names.map((id) => [
  id,
  commands.includes(id) ? "已声明" : "仅运行时",
  artifacts.host.commands.includes(id) ? "已注册" : "未注册",
  extra.find((x) => x[1] === id)?.[0] ||
    cases
      .filter((x) => x[2].split(" ").some((i) => base[i - 1][1] === id))
      .map((x) => x[0])
      .join(" "),
]);
const cleanBase = base
  .map(([kind, id], i) => [i + 1, kind, id])
  .filter(
    ([i, k, id]) =>
      !id.startsWith("arkts.") &&
      !["languages", "snippets", "grammars", "Schema"].includes(k),
  );
const inventory = [
  ["原清单行号", "类别", "标识", "业务组", "界面请求出现情况（含未通过）"],
  ...cleanBase.map(([i, k, id]) => [
    i,
    k,
    id,
    cases
      .filter((c) => c[2].split(" ").includes(String(i)))
      .map((c) => c[0])
      .join(" "),
    k.includes("Webview")
      ? events.find((e) => e[0] === "界面 → 宿主" && e[1] === id)?.[2] || "未知"
      : "不适用",
  ]),
];
const resultTable = [
  ["ID", "测试层", "结果", "验证内容", "证据与限制", "脚本"],
  ...results,
];
const eventTable = [
  [
    "方向",
    "消息名",
    "离线观察",
    "涉及用例（* 表示未通过）",
    "顶层载荷字段，? 表示可选",
  ],
  ...events,
];
const commandTable = [
  ["命令", "声明情况", "宿主状态", "关联场景"],
  ...commandsTable,
];
const extraTable = [
  ["扩展编号", "检查对象", "操作", "预期结果", "条件"],
  ...extra,
];
const businessTable = [
  [
    "场景组",
    "优先级",
    "主流程",
    "仅离线用例关联",
    "前置条件",
    "预期结果",
    "异常步骤",
    "异常验收",
  ],
  ...groups,
];
const detailed = [
  [
    "编号",
    "优先级",
    "关联项",
    "类型",
    "前置条件",
    "操作",
    "预期",
    "全链路状态",
    "离线检查（* 失败）",
  ],
  ...plan.map((r) => [
    ...r.slice(0, 7),
    "待完整验收",
    groups.find((x) => r[0].startsWith(x[0] + "-"))?.[3] || "无",
  ]),
  ...extra.map((r) => [
    r[0],
    "待评估",
    r[1],
    "新增",
    r[4],
    r[2],
    r[3],
    "待完整验收",
    "无",
  ]),
];
const tabs = {
  测试结果: resultTable,
  业务场景: businessTable,
  命令注册: commandTable,
  四向消息: eventTable,
  补充场景: extraTable,
  业务验收: detailed,
  有效基线: inventory,
};
for (const [n, t] of Object.entries(tabs)) csv(n, t);
const stat = (layer) => {
  const items = results.filter((r) => r[1] === layer && r[2] !== "跳过");
  return [layer, items.filter((r) => r[2] === "通过").length, items.length];
};
const summary = {
  vscode:
    specs
      .flatMap((s) => s.tests[0].annotations || [])
      .find((a) => a.type === "vscodeVersion")?.description || "未记录",
  plugin: artifacts.host.version,
  baseline: require("../scripts/extension.cjs").baselineVersion,
  groups: groups.length,
  requests: Object.keys(wire.webviewToHost).length,
  responses: Object.keys(wire.hostToWebview).length,
  skipped: results.filter((r) => r[2] === "跳过").length,
  stats: ["VS Code", "登录态", "离线界面"].map(stat),
  date: desktop.stats.startTime.slice(0, 10),
  contracts: readLog("contracts").match(/pass (\d+)/)?.[1] || "未知",
  totalChecks: Number(readLog("contracts").match(/tests (\d+)/)?.[1]),
  extra: commandsTable.filter((r) => r[1] === "仅运行时").length,
  seen: events.filter((r) => r[2] === "捕获请求").length,
  injected: events.filter((r) => r[2] === "注入事件").length,
  group: groups.filter((x) => x[3] !== "无").length,
};
console.log(summary);
fs.writeFileSync(
  out + "/index.html",
  read("audit/template.html").replace("/*DATA*/", () =>
    JSON.stringify({ summary, tabs }).replaceAll("<", "\\u003c"),
  ),
);

outputs.updateIndex();
