const vscode = require("vscode"),
  path = require("node:path"),
  fs = require("node:fs");
module.exports = async function (doc, ext, write) {
  const spec = ext.packageJSON.contributes.snippets.find(
    (s) => s.language === "arkts",
  );
  const snippets = JSON.parse(
    fs.readFileSync(path.join(ext.extensionPath, spec.path), "utf8"),
  );
  const editor = await vscode.window.showTextDocument(doc);
  const original = doc.getText();
  const results = [];
  const all = () =>
    new vscode.Range(doc.positionAt(0), doc.positionAt(doc.getText().length));
  try {
    for (const [name, s] of Object.entries(snippets)) {
      await vscode.commands.executeCommand("leaveSnippet");
      await editor.edit((e) => e.replace(all(), ""));
      editor.selection = new vscode.Selection(0, 0, 0, 0);
      await vscode.commands.executeCommand("editor.action.insertSnippet", {
        langId: "arkts",
        name,
      });
      const out = doc.getText();
      const tokens =
        s.body
          .join("\n")
          .replace(/\$\{[^}]+\}|\$\d+/g, "")
          .match(/[a-zA-Z_][\w]{2,}/g) || [];
      results.push({
        name,
        expanded: out.trim().length > 0,
        unresolved: /\$\{\d+[:}]/.test(out),
        missing: tokens.filter((x) => !out.includes(x)),
      });
    }
  } finally {
    await vscode.commands.executeCommand("leaveSnippet");
    await editor.edit((e) => e.replace(all(), original));
    await doc.save();
  }
  write("snippets", { results, restored: original === doc.getText() });
};
