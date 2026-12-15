const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const os = require("node:os");
const { candidates, resolveCode } = require("../../scripts/vscode.cjs");

test("显式 CODE_EXE 优先，无效路径不得回退", () => {
  const explicit = path.resolve("missing-editor/Code.exe");
  const env = { CODE_EXE: '"' + explicit + '"', PATH: process.env.PATH };
  assert.deepEqual(candidates(env, process.execPath), [explicit]);
  assert.throws(() => resolveCode(env, process.execPath), /CODE_EXE/);
});
test("自动识别带空格的 PATH 和标准安装目录，兼容已有便携版", (t) => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "suite code "));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  const bin = path.join(root, "bin");
  fs.mkdirSync(bin);
  fs.writeFileSync(path.join(bin, "code.cmd"), "");
  const local = path.join(root, "portable", "Code.exe");
  const options = candidates(
    { PATH: '"' + bin + '"', LOCALAPPDATA: root, ProgramFiles: root },
    local,
  );
  assert.equal(options[0], path.join(root, "Code.exe"));
  assert.ok(
    options.includes(
      path.join(root, "Programs", "Microsoft VS Code", "Code.exe"),
    ),
  );
  assert.ok(options.includes(path.join(root, "Microsoft VS Code", "Code.exe")));
  assert.equal(options.at(-1), local);
});
