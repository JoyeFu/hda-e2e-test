const outputs = require("./artifacts.cjs");
outputs.prepare();
const fs = require("node:fs");
const report = JSON.parse(fs.readFileSync(outputs.summary, "utf8"));
const versions = new Set();
const editors = new Set();
const rows = [];
function* suites(root) {
  for (const s of root.suites || []) {
    yield s;
    yield* suites(s);
  }
}
for (const suite of suites(report))
  for (const spec of suite.specs) {
    const r = spec.tests[0].results.at(-1);
    const version = spec.tests[0].annotations?.find(
      (a) => a.type === "pluginVersion",
    )?.description;
    if (version) versions.add(version);
    const editor = spec.tests[0].annotations?.find(
      (a) => a.type === "vscodeVersion",
    )?.description;
    if (editor) editors.add(editor);
    const id = spec.title.split(" ")[0];
    if (!r) continue;
    const video = r.attachments.find((a) => a.contentType === "video/mp4");
    const obj = r.attachments.find((a) => a.name === "host");
    const host =
      id === "HOST-01" && obj?.path && fs.existsSync(obj.path)
        ? JSON.parse(fs.readFileSync(obj.path, "utf8"))
        : null;
    const missing = host
      ? fs
          .readFileSync(require("../scripts/extension.cjs").inventory, "utf8")
          .split(/\r?\n/)
          .map((s) => s.split('","'))
          .filter(
            (a) =>
              a[1] === "命令" &&
              a[2].startsWith("harmonybot.") &&
              !host.commands.includes(a[2]),
          )
          .map((a) => a[2])
      : [];
    rows.push({
      title: spec.title,
      detail:
        (id === "HOST-01" && !host
          ? "宿主附件不可用，无法展示命令差异。"
          : "") +
        (spec.tests[0].annotations?.find((a) => a.type === "description")
          ?.description ?? spec.title),
      pass: r.status === "passed",
      time: (r.duration / 1000).toFixed(1),
      video: video ? fs.readFileSync(video.path).toString("base64") : "",
      missing: id === "HOST-01" ? missing : [],
      error: r.error?.message?.replace(/\x1b\[[0-9;]*m/g, "").slice(0, 450),
    });
  }
if (!rows.length) throw Error("Empty report");
const count = rows.filter((x) => x.pass).length;
console.log(count, rows.length, rows.filter((x) => x.video).length);
const template = fs.readFileSync("scripts/viewer.html", "utf8");
fs.writeFileSync(
  outputs.gallery,
  template
    .replace(
      "{{VSCODE}}",
      () => [...editors].join(", ").replaceAll("<", "&lt;") || "未记录",
    )
    .replace(
      "{{VERSION}}",
      () => [...versions].join(", ").replaceAll("<", "&lt;") || "未记录",
    )
    .replace("/*DATA*/", () => JSON.stringify(rows).replaceAll("<", "\\u003c")),
);

outputs.updateIndex();
