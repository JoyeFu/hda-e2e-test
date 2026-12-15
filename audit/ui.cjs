const { chromium } = require("playwright"),
  path = require("node:path"),
  os = require("node:os");
const ext =
  process.env.EXT_PATH ||
  path.join(
    os.homedir(),
    ".vscode/extensions/huaweideveloperserviceplatform.harmonyosdevassistantforvscode-0.2.5-win32-x64",
  );
const modes = ["元服务生成", "元服务转换", "三方鸿蒙化", "一多适配"].map(
  (name, i) => ({
    name,
    id: [
      "harmonyos-plugin",
      "harmonyos-ascf",
      "hmos-library-adapter-fast",
      "harmonyos-multi-device",
    ][i],
  }),
);
const session = {
  sessionId: "s1",
  agentName: "Harmony-ACP",
  cwd: "D:/demo",
  modes: { availableModes: modes, currentModeId: "harmonyos-multi-device" },
  models: {
    availableModels: [{ modelId: "demo/fake", name: "Demo Flash" }],
    currentModelId: "demo/fake",
  },
  availableCommands: [],
};
const state = {
  type: "state",
  session,
  activeSessionId: "s1",
  isLoggedIn: true,
  uiConfig: { disableAutoCollapseToolAndThought: false },
};
async function start(browser) {
  const b =
    browser || (await chromium.launch({ channel: "msedge", headless: true }));
  const viewport = { width: 850, height: 980 };
  const dir = process.env.SUITE_VIDEO_DIR;
  const p = await b.newPage({
    viewport,
    ...(dir ? { recordVideo: { dir, size: viewport } } : {}),
  });
  p.setDefaultTimeout(2500);
  const errors = [];
  p.on("pageerror", (e) => errors.push(e.message));
  await p.route("**/*", (r) => {
    const u = new URL(r.request().url()),
      name = u.pathname.slice(1);
    if (
      u.origin !== "https://ui.invalid" ||
      !["index.html", "main.js", "index.css"].includes(name)
    )
      return r.abort();
    return r.fulfill({ path: path.join(ext, "dist/webview", name) });
  });
  await p.addInitScript(() => {
    let cached;
    window.events = [];
    window.acquireVsCodeApi = () => ({
      postMessage: (m) => window.events.push(m),
      setState: (s) => (cached = s),
      getState: () => cached,
    });
  });
  await p.goto("https://ui.invalid/index.html");
  const incoming = [];
  const emit = async (m) => {
    incoming.push(m.type);
    await p.evaluate((m) => window.postMessage(m, "*"), m);
  };
  const logs = () => p.evaluate(() => window.events);
  const see = async () => {
    await p.waitForTimeout(350);
    console.log(
      (await logs()).slice(-14).map((x) => x.type),
      (await p.locator("body").innerText()).slice(-390),
    );
  };
  const click = (name) => p.getByRole("button", { name, exact: true }).click();
  const init = async () => {
    await emit({ type: "privacyGateState", passed: true });
    await emit(state);
    await emit({
      type: "workspaceContext",
      paths: ["D:/demo"],
      projectPath: "D:/demo",
      projectName: "demo",
      isSingleProjectWindow: true,
    });
  };
  return {
    p,
    b,
    emit,
    logs,
    see,
    click,
    init,
    state,
    session,
    modes,
    errors,
    incoming,
  };
}
module.exports = start;
