const fs = require("node:fs");
const path = require("node:path");
const root = path.resolve(__dirname, "../artifacts");
const at = (...parts) => path.join(root, ...parts);
const paths = {
  reports: at("reports"),
  playwright: at("reports", "playwright"),
  gallery: at("reports", "回归报告.html"),
  auditReport: at("reports", "audit"),
  auditIndex: at("reports", "audit", "index.html"),
  summary: at("results", "run-summary.json"),
  desktop: at("results", "desktop"),
  auth: at("results", "auth"),
  audit: at("results", "audit"),
  recordings: at("recordings"),
  auditLogs: at("logs", "audit"),
};
function prepare() {
  for (const dir of [
    paths.reports,
    paths.audit,
    paths.auth,
    paths.recordings,
    paths.auditLogs,
  ])
    fs.mkdirSync(dir, { recursive: true });
}
function updateIndex() {
  prepare();
  const link = (file, title, hint) => {
    const rel = path
      .relative(root, file)
      .split(path.sep)
      .map(encodeURIComponent)
      .join("/");
    const exists = fs.existsSync(file);
    const date = exists
      ? fs.statSync(file).mtime.toLocaleString("zh-CN")
      : "尚未生成";
    const tag = exists ? 'a href="' + rel + '"' : "div";
    return (
      "<" +
      tag +
      "><b>" +
      title +
      "</b><small>" +
      date +
      "</small><p>" +
      hint +
      "</p></" +
      (exists ? "a" : "div") +
      ">"
    );
  };
  const batch = fs
    .readdirSync(paths.recordings)
    .filter((x) => /^all-[\dTZ.-]+$/.test(x))
    .sort()
    .reverse()
    .find((x) => fs.existsSync(at("recordings", x, "index.html")));
  const cards = [
    link(
      at("reports", "playwright", "index.html"),
      "最近一次桌面测试",
      "查看通过、失败、断言和附件 · npm.cmd test",
    ),
    link(
      paths.auditIndex,
      "综合审计",
      "查看功能覆盖、协议和登录态结果 · npm.cmd run audit",
    ),
    link(
      paths.gallery,
      "桌面录像回放",
      "先运行 npm.cmd run record，再运行 npm.cmd run gallery",
    ),
    ...(batch
      ? [
          link(
            at("recordings", batch, "index.html"),
            "最近一批综合录像",
            "打开批次报告，按用例筛选视频",
          ),
        ]
      : []),
    ...(fs.existsSync(at("reports", "history"))
      ? [
          link(
            at("reports", "history"),
            "历史报告",
            "迁移前保留的本机报告与快照",
          ),
        ]
      : []),
    link(paths.recordings, "全部录像", "按时间查找录制批次和登录态视频"),
    link(at("results"), "原始结果", "JSON 摘要、失败截图和测试附件"),
    link(at("logs"), "运行日志", "查看各阶段的终端输出"),
  ];
  fs.writeFileSync(
    at("index.html"),
    `<!doctype html><html lang="zh-CN"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>测试报告</title>
<style>body{font:16px/1.6 system-ui;color:#193045;background:#f2f6fa;margin:5vh auto;padding:0 16px;max-width:760px}a,div{display:block;background:white;color:inherit;padding:16px 22px;margin:12px 0;border-radius:12px;text-decoration:none;border:1px solid #dbe4eb}a:hover{border-color:#17766e}a b{color:#00685e}small{float:right;color:#52697a}p{margin:6px 0 0;color:#52697a;font-size:14px}</style>
<header>HarmonyOS Developer Suite</header><h1>测试报告</h1><p>各报告独立更新，时间为文件修改时间。重新生成目录请运行 npm.cmd run reports。</p>${cards.join("")}</html>`,
  );
}
module.exports = { ...paths, prepare, updateIndex };
if (require.main === module) {
  updateIndex();
  console.log(at("index.html"));
}
