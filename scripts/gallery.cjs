const fs = require("node:fs");
const report = JSON.parse(fs.readFileSync("artifacts/reports/run-summary.json", "utf8"));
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
    const id = spec.title.split(" ")[0];
    if (!r) continue;
    const video = r.attachments.find((a) => a.contentType === "video/mp4");
    const obj = r.attachments.find((a) => a.name === "host");
    const host = obj ? JSON.parse(fs.readFileSync(obj.path, "utf8")) : null;
    const missing = host
      ? fs
          .readFileSync("data/inventory-0.2.5.csv", "utf8")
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
        spec.tests[0].annotations?.find((a) => a.type === "description")
          ?.description ?? spec.title,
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
  "artifacts/reports/回归报告.html",
  template.replace("/*DATA*/", () =>
    JSON.stringify(rows).replaceAll("<", "\\u003c"),
  ),
);
