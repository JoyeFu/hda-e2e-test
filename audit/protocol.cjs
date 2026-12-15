const outputs = require("../scripts/artifacts.cjs");
outputs.prepare();
const ts = require("ts-api"),
  fs = require("fs"),
  path = require("path");
const { root: ext } = require("../scripts/extension.cjs").target();
const root = path.join(ext, "dist/protocol");
const list = [
  ["webviewToHost", "WebviewToHostMessage", "type"],
  ["hostToWebview", "HostToWebviewMessage", "type"],
  ["hostToCore", "HostToCoreMessage", "cmd"],
  ["coreToHost", "CoreToHostMessage", "type"],
];
const file = (f) => path.join(root, f + ".d.ts");
const program = ts.createProgram(
  list.map((x) => file(x[0])),
  {
    noLib: true,
    types: [],
    skipLibCheck: true,
    strict: true,
    moduleResolution: ts.ModuleResolutionKind.NodeJs,
  },
);
const checker = program.getTypeChecker();
const report = {};
for (const [f, n, d] of list) {
  const src = program.getSourceFile(file(f)),
    node = src.statements.find((x) => x.name?.text === n);
  const t = checker.getTypeAtLocation(node);
  const data = {};
  for (const item of t.types) {
    const prop = item.getProperty(d);
    if (!prop) throw Error("unknown " + checker.typeToString(item));
    const kind = checker.getTypeOfSymbolAtLocation(prop, node);
    for (const v of kind.isUnion() ? kind.types : [kind]) {
      if (!v.value) throw Error(n + " nonliteral " + checker.typeToString(v));
      const fields = item
        .getProperties()
        .filter((x) => x.name !== d)
        .map((x) => x.name + (x.flags & ts.SymbolFlags.Optional ? "?" : ""))
        .sort();
      const actions = item.getProperty("action");
      const act = actions
        ? checker.getTypeOfSymbolAtLocation(actions, node)
        : null;
      data[v.value] = [
        ...new Set([
          ...(data[v.value] || []),
          fields.join(" ") +
            (act
              ? " / " +
                (act.types || [act])
                  .map((x) => x.value || checker.typeToString(x))
                  .join(",")
              : ""),
        ]),
      ];
    }
  }
  report[f] = data;
  console.log(f, Object.keys(data).length);
}
const rootCsv = fs
  .readFileSync(require("../scripts/extension.cjs").inventory, "utf8")
  .split(/\r?\n/)
  .slice(1)
  .map((x) => x.split('","'))
  .filter((x) => x[1]?.includes("Webview"))
  .map((x) => x[2]);
console.log(
  "新发现的请求",
  Object.keys(report.webviewToHost).filter((t) => !rootCsv.includes(t)),
  "仅见于旧清单",
  rootCsv.filter((t) => !(t in report.webviewToHost)),
);
fs.writeFileSync(
  outputs.audit + "/protocol.json",
  JSON.stringify(report, null, 2),
);

outputs.updateIndex();
