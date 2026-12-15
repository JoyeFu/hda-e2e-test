const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { target } = require("../../scripts/extension.cjs");

test("按清单识别插件，多个版本时要求明确选择", (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "suite-versions-"));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  function install(version) {
    const publisher = "HuaweiDeveloperServicePlatform",
      name = "harmonyosdevassistantforvscode";
    const root = path.join(
      dir,
      publisher + "." + name + "-" + version + "-win32-x64",
    );
    fs.mkdirSync(root);
    fs.writeFileSync(
      path.join(root, "package.json"),
      JSON.stringify({ publisher, name, version }),
    );
    return root;
  }
  assert.throws(() => target("", dir), /EXT_PATH/);
  const next = install("0.3.0");
  assert.deepEqual(target("", dir), { root: next, version: "0.3.0" });
  const old = install("0.2.5");
  assert.throws(() => target("", dir), /EXT_PATH/);
  assert.equal(target(next, dir).version, "0.3.0");
  assert.equal(target(old, dir).version, "0.2.5");
  fs.writeFileSync(path.join(old, "package.json"), "{}");
  assert.throws(() => target(old, dir), /插件标识/);
});
