const vscode = require("vscode"),
  fs = require("node:fs"),
  path = require("node:path");
exports.activate = async () => {
  const folder = vscode.workspace.workspaceFolders[0].uri.fsPath;
  const write = (name, x) => {
    const out = path.join(folder, "..", name + ".json");
    fs.writeFileSync(out + ".tmp", JSON.stringify(x));
    fs.renameSync(out + ".tmp", out);
  };
  try {
    const ext = vscode.extensions.getExtension(
      "HuaweiDeveloperServicePlatform.harmonyosdevassistantforvscode",
    );
    if (!ext) throw Error("Missing extension");
    await ext.activate();
    if (fs.existsSync(path.join(folder, "assistant.check"))) {
      const expected = ext.packageJSON.contributes.commands
        .map((c) => c.command)
        .filter((id) => id.startsWith("harmonybot."));
      let commands = [];
      for (let n = 0; n <= 30; n++) {
        commands = (await vscode.commands.getCommands(true)).filter((x) =>
          x.startsWith("harmonybot."),
        );
        if (expected.every((id) => commands.includes(id)) || n === 30) break;
        await new Promise((r) => setTimeout(r, 350));
      }
      const defaults = {};
      for (const [id, def] of Object.entries(
        ext.packageJSON.contributes.configuration.properties,
      ))
        if (id.startsWith("harmonybot.")) {
          const found = vscode.workspace.getConfiguration().inspect(id);
          defaults[id] =
            !!found &&
            JSON.stringify(found.defaultValue) === JSON.stringify(def.default);
        }
      write("host", {
        commands,
        defaults,
        active: ext.isActive,
        version: ext.packageJSON.version,
      });
      return;
    }
    const example = await vscode.workspace.openTextDocument(
      vscode.Uri.file(
        path.join(folder, "entry/src/main/ets/pages/Example.ets"),
      ),
    );
    await vscode.window.showTextDocument(example);
    if (fs.existsSync(path.join(folder, "snippets.check"))) {
      await require("./snippets")(example, ext, write);
      return;
    }
    for (let n = 0; n < 30; n++) {
      const ids = await vscode.commands.getCommands(true);
      if (
        ids.includes("arkts.restartServer") &&
        ids.includes("harmonybot.addToChat")
      )
        break;
      await new Promise((r) => setTimeout(r, 350));
    }
    const commands = (await vscode.commands.getCommands(true)).filter((x) =>
      /^(arkts|harmonybot)\./.test(x),
    );
    const defaults = {};
    for (const id of Object.keys(
      ext.packageJSON.contributes.configuration.properties,
    )) {
      const entry = vscode.workspace.getConfiguration().inspect(id);
      if (entry)
        defaults[id] =
          JSON.stringify(entry.defaultValue) ===
          JSON.stringify(
            ext.packageJSON.contributes.configuration.properties[id].default,
          );
    }
    write("host", {
      commands,
      defaults,
      active: ext.isActive,
      version: ext.packageJSON.version,
    });
    if (fs.existsSync(path.join(folder, "language.check"))) {
      await require("./language")(example, write);
      return;
    }
    const uri = vscode.Uri.file(path.join(folder, "main_pages.json"));
    const doc = await vscode.workspace.openTextDocument(uri);
    await vscode.window.showTextDocument(doc);
    const wait = async (fn) => {
      for (let n = 0; n < 120; n++) {
        if (fn()) return;
        await new Promise((r) => setTimeout(r, 150));
      }
      throw Error(
        "Timeout: " +
          JSON.stringify(
            vscode.languages.getDiagnostics(uri).map((x) => x.message),
          ),
      );
    };
    const issue = () =>
      vscode.languages
        .getDiagnostics(uri)
        .find((d) => /array/i.test(d.message));
    await wait(issue);
    const before = issue().message;
    const edit = new vscode.WorkspaceEdit();
    edit.replace(uri, doc.lineAt(0).range, '{"src":["pages/Index"]}');
    if (!(await vscode.workspace.applyEdit(edit)) || !(await doc.save()))
      throw Error("Save failed");
    await wait(() => !vscode.languages.getDiagnostics(uri).length);
    write("schema", { before, after: doc.getText() });
  } catch (e) {
    write("problem", String(e));
  }
};
