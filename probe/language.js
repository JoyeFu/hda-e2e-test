const vscode = require("vscode");
const fs = require("fs"),
  path = require("path");
module.exports = async function (doc, write) {
  const cmd = (n, ...a) =>
    vscode.commands.executeCommand(
      "vscode.execute" + n + "Provider",
      doc.uri,
      ...a,
    );
  const pos = new vscode.Position(1, 23);
  const results = {};
  const timeout = (work, ms) =>
    new Promise((resolve, reject) => {
      const timer = setTimeout(() => reject(Error("timeout")), ms);
      Promise.resolve(work).then(
        (x) => {
          clearTimeout(timer);
          resolve(x);
        },
        (e) => {
          clearTimeout(timer);
          reject(e);
        },
      );
    });
  const run = async (name, f) => {
    try {
      results[name] = await timeout(f(), 15000);
    } catch (e) {
      results[name] = { error: e.name };
    }
  };
  await run("definition", async () => {
    for (let n = 0; n < 8; n++) {
      const found = await cmd("Definition", pos);
      if (found?.length)
        return found.map((x) => ({
          line: (x.range || x.targetSelectionRange).start.line,
          local: (x.uri || x.targetUri).fsPath === doc.uri.fsPath,
        }));
      await new Promise((r) => setTimeout(r, 700));
    }
    return [];
  });
  await run("references", async () =>
    ((await cmd("Reference", pos)) || [])
      .filter((x) => x.uri.fsPath === doc.uri.fsPath)
      .map((x) => x.range.start.line),
  );
  await run("symbols", async () =>
    ((await cmd("DocumentSymbol")) || []).map((x) => x.name),
  );
  await run("rename", async () => {
    const e = await cmd("DocumentRename", pos, "verifiedExample");
    return e?.get(doc.uri)?.map((x) => [x.range.start.line, x.newText]) || [];
  });
  await run("hover", async () =>
    ((await cmd("Hover", pos)) || []).some((h) =>
      h.contents.some((c) => (c.value || String(c)).includes("exampleValue")),
    ),
  );
  for (const [name, bad] of [
    ["diagnostics", 'const badNumber: number = "not a number";'],
    ["syntax", "const broken = ;"],
  ])
    await run(name, async () => {
      const original = doc.getText();
      const edit = new vscode.WorkspaceEdit();
      edit.insert(doc.uri, new vscode.Position(2, 0), bad + "\n");
      if (!(await vscode.workspace.applyEdit(edit))) throw Error("edit");
      await doc.save();
      const issues = () =>
        vscode.languages
          .getDiagnostics(doc.uri)
          .filter(
            (d) =>
              d.severity === vscode.DiagnosticSeverity.Error &&
              d.range.start.line === 2,
          );
      for (let i = 0; i < 24 && !issues().length; i++)
        await new Promise((r) => setTimeout(r, 350));
      const count = issues().length;
      const fix = new vscode.WorkspaceEdit();
      fix.delete(doc.uri, new vscode.Range(2, 0, 3, 0));
      if (!(await vscode.workspace.applyEdit(fix))) throw Error("fix");
      await doc.save();
      for (let i = 0; i < 20 && issues().length; i++)
        await new Promise((r) => setTimeout(r, 220));
      return {
        count,
        after: issues().length,
        restored:
          doc.getText() === original &&
          doc.getText() === fs.readFileSync(doc.uri.fsPath, "utf8"),
      };
    });
  write("language", results);
};
