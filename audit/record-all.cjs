const outputs = require("../scripts/artifacts.cjs");
require("../scripts/vscode.cjs").prepareCode();
outputs.prepare();
const fs = require("node:fs"),
  path = require("node:path"),
  { spawnSync } = require("node:child_process");
process.chdir(path.resolve(__dirname, ".."));
const flags = process.argv.slice(2);
if (flags.some((f) => !["--no-live", "--smoke"].includes(f)))
  throw Error("仅支持 --no-live 或 --smoke");
const smoke = flags.includes("--smoke"),
  live = !smoke && !flags.includes("--no-live");
const folder = path.resolve(
  outputs.recordings,
  "all-" + new Date().toISOString().replace(/[:.]/g, "-"),
);
const videos = path.join(folder, "videos");
fs.mkdirSync(videos, { recursive: true });
const rows = [],
  stages = [];
const file = (n) => path.join(folder, n);
const save = () => {
  const data = { batch: path.basename(folder), live, smoke, rows, stages };
  fs.writeFileSync(file("results.json"), JSON.stringify(data, null, 2));
  fs.writeFileSync(
    file("index.html"),
    fs
      .readFileSync("audit/record.html", "utf8")
      .replace("/*DATA*/", () =>
        JSON.stringify(data).replaceAll("<", "\\u003c"),
      ),
  );
};
function add(group, id, name, pass, ext = "mp4", skipped = false) {
  const clip = ext ? id + "." + ext : "";
  const recorded =
    !!clip &&
    fs.existsSync(path.join(videos, clip)) &&
    fs.statSync(path.join(videos, clip)).size > 0;
  rows.push({
    group,
    id,
    name,
    pass,
    skipped,
    clip: recorded ? "videos/" + clip : "",
    missing: !!ext && !recorded,
  });
}
function run(id, name, args, env = {}, result) {
  console.log("\n▶", name);
  const r = spawnSync(process.execPath, args, {
    stdio: "inherit",
    windowsHide: true,
    env: {
      ...process.env,
      LSP_ONLY: "0",
      RECORD: "0",
      SUITE_VIDEO_DIR: "",
      CHAT_VIDEO: "0",
      SUITE_SMOKE: smoke ? "1" : "0",
      SUITE_VIDEO_DIR: "",
      SUITE_CLIP: "",
      ...env,
    },
  });
  const ok = r.status === 0;
  const stage = { id, name, ok };
  stages.push(stage);
  try {
    if (result) result(ok);
    else add("无画面检查", id, name, ok, null);
  } catch (e) {
    stage.ok = false;
    console.error("结果读取失败", id, e.name);
    add("执行异常", id, name, false, null);
  }
  save();
}
const nodeTest = "node_modules/@playwright/test/cli.js";
console.log("本批次报告", file("index.html"));
console.log(
  live ? "包含真实 DeepSeek 双模型调用，可能产生费用。" : "跳过付费模型调用。",
);
save();
run("TSC", "TypeScript 类型检查", [
  "node_modules/typescript/bin/tsc",
  "--noEmit",
]);
run("BASE", "非 LSP 静态检查", [
  "--test",
  "--test-reporter=dot",
  "tests/contracts/contracts.cjs",
]);
run("WIRE", "四向消息清单", ["audit/protocol.cjs"]);
run("AUTH-SELF", "虚拟凭据与登录桥接自检", ["auth/start.cjs", "selftest"]);
run(
  "DESKTOP",
  "VS Code 桌面与宿主",
  [nodeTest, "test", "--reporter=list,json", ...(smoke ? ["-g", "UI-01"] : [])],
  {
    RECORD: "1",
    SUITE_VIDEO_DIR: videos,
    PLAYWRIGHT_JSON_OUTPUT_NAME: file("desktop.json"),
  },
  () => {
    const suites = JSON.parse(
      fs.readFileSync(file("desktop.json"), "utf8"),
    ).suites;
    const specs = suites.flatMap((x) => x.specs);
    if (!specs.length) throw Error();
    for (const spec of specs) {
      const id = spec.title.split(" ")[0];
      add(
        "VS Code",
        id,
        spec.title.slice(id.length + 1),
        spec.tests[0].results.at(-1)?.status === "passed",
      );
    }
  },
);
for (const [mode, id, name] of [
  [
    smoke ? "reuse" : "test",
    "SIGNED-UI",
    "登录后工具栏与输入区（账号与密钥页不录制）",
  ],
  ["context", "SIGNED-CTX", "编辑器整文件和选区引用"],
  ...(live ? [["models", "SIGNED-AI", "DeepSeek 供应商和自定义模型回显"]] : []),
]) {
  run(
    id,
    name,
    [
      "auth/start.cjs",
      mode,
      ...(smoke && mode === "reuse" ? ["-g", "SIGNED-SESSION-01"] : []),
    ],
    {
      SUITE_VIDEO_DIR: videos,
      SUITE_AUTH_JSON: file(id + ".json"),
      CHAT_VIDEO: mode === "models" ? "1" : "0",
    },
    () => {
      const data = JSON.parse(fs.readFileSync(file(id + ".json"), "utf8"));
      if (!data.rows.length) throw Error("缺少登录用例结果");
      for (const row of data.rows) {
        const skipped = row.status === "skipped";
        add(
          "登录态",
          row.id,
          row.name + (row.reason ? " · " + row.reason : ""),
          row.status === "passed",
          row.video && !skipped ? "mp4" : null,
          skipped,
        );
      }
    },
  );
}
run(
  "WEB",
  "离线 Webview",
  ["audit/web.cjs"],
  { SUITE_VIDEO_DIR: videos, SUITE_WEB_JSON: file("web.json") },
  () => {
    const results = JSON.parse(fs.readFileSync(file("web.json"), "utf8"));
    if (!results.length) throw Error();
    for (const r of results) add("离线界面", r.id, r.name, r.pass, "webm");
  },
);
const failed = rows.filter((x) => !x.pass && !x.skipped),
  missing = rows.filter((x) => x.missing);
console.log(
  "\n录像",
  rows.filter((r) => r.clip).length,
  "未通过",
  failed.map((x) => x.id).join(", ") || "无",
  "缺录像",
  missing.map((x) => x.id).join(", ") || "无",
);
console.log("报告", file("index.html"));
if (failed.length || missing.length || stages.some((s) => !s.ok))
  process.exitCode = 1;

outputs.updateIndex();
