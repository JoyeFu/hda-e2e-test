const outputs = require("../scripts/artifacts.cjs");
require("../scripts/vscode.cjs").prepareCode();
outputs.prepare();
const fs = require("fs"),
  path = require("path"),
  { spawnSync } = require("child_process");
process.chdir(path.resolve(__dirname, ".."));
const cli = "node_modules/@playwright/test/cli.js";
const logDir = outputs.auditLogs;
fs.mkdirSync(logDir, { recursive: true });
let failed = false;
function run(name, args, env = {}, artifact) {
  const file = path.join(logDir, name + ".log");
  if (artifact && fs.existsSync(artifact)) fs.unlinkSync(artifact);
  console.log("Running", name);
  const fd = fs.openSync(file, "w");
  const r = spawnSync(process.execPath, args, {
    stdio: ["ignore", fd, fd],
    env: {
      ...process.env,
      LSP_ONLY: "0",
      RECORD: "0",
      SUITE_VIDEO_DIR: "",
      CHAT_VIDEO: "0",
      ...env,
    },
    windowsHide: true,
  });
  fs.closeSync(fd);
  if (r.error) throw r.error;
  if (r.status !== 0) failed = true;
  console.log(name, r.status === 0 ? "PASS" : "CHECK", file);
  if (artifact && !fs.existsSync(artifact))
    throw Error("缺少本次运行证据 " + artifact);
}
run("typecheck", ["node_modules/typescript/bin/tsc", "--noEmit"]);
run("contracts", [
  "--test",
  "--test-reporter=spec",
  "tests/contracts/contracts.cjs",
]);
run("protocol", ["audit/protocol.cjs"], {}, outputs.audit + "/protocol.json");
run(
  "desktop-final",
  [cli, "test", "--reporter=list,json"],
  {
    SUITE_AUDIT: "1",
    PLAYWRIGHT_JSON_OUTPUT_NAME: outputs.audit + "/desktop-final.json",
  },
  outputs.audit + "/desktop-final.json",
);
run("reuse4", ["auth/start.cjs", "reuse"]);
run("context2", ["auth/start.cjs", "context"]);
run("web-final", ["audit/web.cjs"], {}, outputs.audit + "/web-results.json");
run("report", ["audit/report.cjs"], {}, outputs.auditIndex);
run("validate", ["audit/validate.cjs"]);
console.log(outputs.auditIndex);
if (failed) process.exitCode = 1;
