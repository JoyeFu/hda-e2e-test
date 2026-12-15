const { test } = require("node:test");
const assert = require("node:assert/strict");
const { execFileSync } = require("node:child_process");
const path = require("node:path"),
  os = require("node:os"),
  fs = require("node:fs");
const root =
  process.env.EXT_PATH ||
  path.join(
    os.homedir(),
    ".vscode/extensions/huaweideveloperserviceplatform.harmonyosdevassistantforvscode-0.2.5-win32-x64",
  );
const manifest = require(path.join(root, "package.json")).contributes;
const Ajv = require("ajv");
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "suite-baseline-"));
const csv = path.join(tmp, "current.csv");
const rows = (f) =>
  fs
    .readFileSync(f, "utf8")
    .split(/\r?\n/)
    .slice(1)
    .filter(Boolean)
    .filter((x) => !/"(languages|snippets|grammars|Schema)"|"arkts\./.test(x))
    .map((x) => x.split('","').slice(1, 4).join(" | "));
const ids=fs.readFileSync("data/inventory-0.2.5.csv","utf8").split(/\r?\n/).slice(1).map(x=>x.split('","').slice(1,4).join(" | "))
const baseline = rows("data/inventory-0.2.5.csv");
execFileSync(process.execPath, ["scripts/inventory.cjs", root, csv]);
const actual = rows(csv);
fs.unlinkSync(csv);
fs.rmdirSync(tmp);
test("BASE 版本基线条目和新增项", () => {
  assert.equal(baseline.length, 175);
  assert.equal(actual.length, baseline.length);
  assert.equal(new Set(actual).size, actual.length);
});
baseline.forEach((line, i) =>
  test("DECL-" + String(ids.indexOf(line)+1).padStart(3, "0") + " " + line, () =>
    assert.ok(actual.includes(line), line),
  ),
);
function compile(schema) {
  const ajv = new Ajv({ strict: false, allowUnionTypes: true });
  require("ajv-formats")(ajv);
  return ajv.compile(schema);
}
for (const [name, def] of Object.entries(manifest.configuration.properties))
  if (name.startsWith("harmonybot."))
    test("CONFIG " + name, () => {
      const valid = compile(def);
      assert.ok(valid(def.default), JSON.stringify(valid.errors));
      assert.equal(valid(def.type === "boolean" ? "false" : false), false);
      if (def.enum)
        for (const v of [...def.enum, "__invalid__"])
          assert.equal(valid(v), v !== "__invalid__");
    });
const samples = [
  [
    "module.json5",
    { module: { name: "entry", type: "entry", deviceTypes: ["phone"] } },
    { module: { name: "entry", type: "xyz", deviceTypes: ["phone"] } },
  ],
  ["oh-package.json5", { modelVersion: "6.0.0" }, { modelVersion: 42 }],
  ["build-profile.json5", { modules: [] }, { modules: "oops" }],
  ["main_pages.json", { src: ["pages/Index"] }, { src: [1] }],
  [
    "**/AppScope/app.json5",
    {
      app: {
        bundleName: "com.demo.test",
        icon: "$media:app_icon",
        label: "$string:app_name",
        versionCode: 1,
        versionName: "1.0.0",
      },
    },
    {},
  ],
  [
    "**/resources/**/element/*.json",
    { string: [{ name: "title", value: "标题" }] },
    { string: "bad" },
  ],
  ["hvigor-config.json5", { modelVersion: "6.0.0" }, { modelVersion: false }],
];
for (const [name, ok, bad] of process.env.LSP_ONLY === "1" ? samples : [])
  test("SCHEMA " + name, () => {
    const src = manifest.jsonValidation.find((x) => x.fileMatch === name);
    const valid = compile(require(path.join(root, src.url)));
    assert.ok(valid(ok), JSON.stringify(valid.errors));
    assert.equal(valid(bad), false);
    assert.ok(valid(ok));
  });

