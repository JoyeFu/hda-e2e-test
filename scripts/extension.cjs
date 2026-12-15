const fs = require("node:fs");
const path = require("node:path");
const os = require("node:os");
const id = "huaweideveloperserviceplatform.harmonyosdevassistantforvscode";
const baselineVersion = require("../data/baseline.json").version;
const inventory = path.join(
  __dirname,
  "..",
  "data",
  "inventory-" + baselineVersion + ".csv",
);

function target(
  explicit = process.env.EXT_PATH,
  extensions = path.join(os.homedir(), ".vscode", "extensions"),
) {
  let root = explicit;
  if (!root) {
    const matches = fs.existsSync(extensions)
      ? fs
          .readdirSync(extensions)
          .filter((name) => name.toLowerCase().startsWith(id + "-"))
          .map((name) => path.join(extensions, name))
          .filter((dir) => fs.existsSync(path.join(dir, "package.json")))
      : [];
    if (matches.length !== 1)
      throw Error(
        "找到 " +
          matches.length +
          " 个插件目录，请设置 EXT_PATH 指向被测插件目录。\n" +
          matches.join("\n"),
      );
    root = matches[0];
  }
  root = path.resolve(root);
  const file = path.join(root, "package.json");
  if (!fs.existsSync(file)) throw Error("请检查 EXT_PATH，缺少 " + file);
  const manifest = JSON.parse(fs.readFileSync(file, "utf8"));
  const version = manifest.version;
  if (
    (manifest.publisher + "." + manifest.name).toLowerCase() !== id ||
    !/^\d+\.\d+\.\d+([-+][A-Za-z0-9.+-]+)?$/.test(version)
  )
    throw Error("插件标识或版本无效，请检查 " + file);
  return { root, version };
}

module.exports = { target, inventory, baselineVersion };
if (require.main === module) {
  const { root, version } = target();
  console.log("被测插件", version, root);
  console.log("对照基线", baselineVersion, inventory);
  if (!fs.existsSync(inventory)) throw Error("缺少对照清单");
  if (version !== baselineVersion)
    console.log("跨版本回归，请复核契约差异和清单序号。");
}
