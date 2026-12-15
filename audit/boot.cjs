const { chromium } = require("playwright");
const start = require("./ui.cjs");
async function boot(browser, how = "ready") {
  const ui = await start(browser);
  const { p, init, emit, modes, logs } = ui;
  const wait = async (type) => {
    await p.waitForFunction(
      (t) => window.events.some((e) => e.type === t),
      type,
    );
    return (await logs()).filter((x) => x.type === type).at(-1);
  };
  const send = async (text = "demo") => {
    await p.locator("textarea").fill(text);
    await ui.click("发送消息");
    return wait("enqueueMessage");
  };
  const deliver = async () => {
    const m = await send();
    const mid = {
      conversationId: m.conversationId,
      sessionId: m.sessionId,
      messageId: m.messageId,
      turnId: "turn1",
    };
    await emit({
      type: "messageQueueOperationResult",
      ...mid,
      operationId: m.operationId,
      ok: true,
    });
    await emit({
      type: "messageQueueDelivery",
      ...mid,
      kind: "prompt",
      input: m.input,
    });
    await emit({ type: "promptStart", ...mid, tabId: m.conversationId });
    await p.getByRole("status", { name: "正在生成" }).waitFor();
    return mid;
  };
  if (how !== "raw") {
    await init();
    const req = await wait("loadAgentGuideState");
    await emit({
      ...req,
      type: "agentGuideState",
      status: how,
      modeId: modes[3].id,
      modelId: "demo/fake",
      modes,
    });
    if (how === "ready") {
      await p.locator("textarea").waitFor();
      await p.waitForFunction(
        () => document.querySelectorAll("button[aria-label=更多]").length === 1,
      );
      const pm = await wait("getPermissionMode");
      await emit({
        ...pm,
        type: "permissionModeState",
        scope: "global",
        sessionId: "s1",
        mode: "ask",
        version: 1,
      });
    }
  }
  return { ...ui, wait, send, deliver };
}
module.exports = boot;
