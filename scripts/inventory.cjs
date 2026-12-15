const fs = require("node:fs"),
  path = require("node:path");
const base = process.argv[2];
if (!base) throw Error("node scripts/inventory.cjs <插件目录> [输出文件]");
const read = (x) => fs.readFileSync(path.join(base, x), "utf8");
const p = JSON.parse(read("package.json")),
  c = p.contributes;
let rows = [];
function add(kind, id, desc = "") {
  rows.push([p.version, kind, id, desc, "待核验", "", ""]);
}
for (const x of c.commands) add("命令", x.command, x.title);
for (const [k, v] of Object.entries(c.menus))
  for (const x of v) add(k, x.command, x.when);
for (const x of c.keybindings)
  add("快捷键", x.command, x.key + " " + (x.when || ""));
for (const x of Object.keys(c.configuration.properties)) add("设置", x);
for (const x of c.jsonValidation) add("Schema", x.fileMatch, x.url);
for (const k of ["languages", "grammars", "snippets"])
  for (const x of c[k])
    add(k, x.id || x.language, x.path || x.extensions?.join(" "));
for (const [k, v] of Object.entries(c.views))
  for (const x of v) add("视图", x.id, k);
let types = new Set();
for (const [name, stop] of [
  ["webviewToHost"],
  ["message/model/webviewToHost"],
  ["types/agentGuide", "agentGuideState"],
  ["types/messageQueue", "messageQueueState"],
  ["types/permissionMode", "permissionModeState"],
]) {
  const src = read("dist/protocol/" + name + ".d.ts");
  for (const m of src.matchAll(/\btype:\s*((?:["'][\w.-]+["']\s*\|?\s*)+)/g)) {
    const a = m[1].match(/[\w.-]+/g);
    if (a.includes(stop)) break;
    for (const t of a) types.add(t);
  }
}
for (const t of types) add("Webview→Host 候选", t);
const data = [
  [
    "版本",
    "类别",
    "标识",
    "说明或条件",
    "核验状态",
    "用例ID",
    "证据或排除理由",
  ],
  ...rows,
];
const dest = process.argv[3] || "inventory-" + p.version + ".csv";
fs.writeFileSync(
  dest,
  "\ufeff" +
    data
      .map((r) =>
        r
          .map((x) => '"' + String(x ?? "").replaceAll('"', '""') + '"')
          .join(","),
      )
      .join("\r\n"),
  { flag: "wx" },
);
console.log(rows.length, types.size);
