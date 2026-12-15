const outputs = require("../scripts/artifacts.cjs");
outputs.prepare();
const { chromium } = require("playwright");
const { expect } = require("@playwright/test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const boot = require("./boot.cjs");
const sets = [];
function check(id, group, name, fn, how = "ready") {
  sets.push({ id, group, name, fn, how });
}
const end = {
  type: "promptEnd",
  sessionId: "s1",
  turnId: "turn1",
  stopReason: "end_turn",
};
const chunk = (text, sessionId = "s1") => ({
  type: "sessionUpdate",
  sessionId,
  update: {
    sessionUpdate: "agent_message_chunk",
    content: { type: "text", text },
  },
});
const queue = {
  conversationId: "chat-default",
  sessionId: "s1",
  revision: 3,
  paused: true,
  steerSupported: true,
  items: [
    {
      messageId: "m1",
      preview: "waiting-1",
      attachmentCount: 0,
      status: "pending",
      canSteer: false,
    },
  ],
  deliveries: [],
};
const cfg = {
  id: "fake1",
  name: "Demo saved",
  model: "demo",
  apiKey: "",
  hasApiKey: true,
  protocol: "openai-compatible",
  url: "https://model.invalid",
  enabled: true,
};
const app = {
  appId: "100006",
  appName: "SampleApp",
  projectId: "proj",
  teamId: "org",
  teamName: "Studio",
  packageName: "com.example.sample",
  packageType: 1,
  apiLevel: 12,
};
const setting = (tab) => ({ type: "openSettings", tab });
check(
  "W01",
  "START-01",
  "冷启动发出 ready 且未显示可操作聊天框",
  async ({ wait, p }) => {
    await wait("ready");
    await expect(p.locator("textarea")).toHaveCount(0);
  },
  "raw",
);
check(
  "W02",
  "ACCOUNT-02",
  "未登录时点击华为按钮只派发一次登录请求",
  async ({ emit, click, wait, only }) => {
    await emit({ type: "showLoginPage", isLoggedIn: false });
    await click("华为账号登录");
    await wait("login");
    await only("login");
  },
  "raw",
);
check(
  "W03",
  "ACCOUNT-03",
  "账号菜单昵称及退出消息",
  async ({ emit, click, wait, text }) => {
    await emit({ type: "showLoginUserInfo", userName: "TestNick" });
    await click("登录");
    await expect(text("TestNick")).toBeVisible();
    await click("退出登录");
    await wait("logout");
  },
);
check(
  "W04",
  "START-02",
  "首次引导选择元服务生成并回传工作区",
  async ({ text, wait }) => {
    await text("元服务生成").click();
    const m = await wait("selectAgentGuideMode");
    assert.equal(m.modeId, "harmonyos-plugin");
    assert.equal(m.workspaceId, "D:/demo");
  },
  "required",
);
check(
  "W05",
  "CHAT-01",
  "空白内容禁发，中文多行和表情保持原样",
  async ({ p, btn, send }) => {
    await p.locator("textarea").fill("   ");
    await expect(btn("发送消息")).toBeDisabled();
    const s = "测试😀\n示例代码";
    const m = await send(s);
    assert.equal(m.input.text, s);
    assert.equal(m.input.modelId, "demo/fake");
    assert.equal(m.sessionId, "s1");
  },
);
check(
  "W06",
  "CHAT-02",
  "停止按钮仅取消当前任务，结束后允许继续",
  async ({ deliver, click, wait, emit, only, btn }) => {
    await deliver();
    await click("停止当前任务并暂停队列");
    const m = await wait("cancelTurn");
    assert.equal(m.sessionId, "s1");
    assert.equal(m.tabId, "chat-default");
    await only("cancelTurn");
    await emit({ ...end, stopReason: "cancelled" });
    await expect(btn("新建会话")).toBeEnabled();
  },
);
check(
  "W07",
  "CHAT-01",
  "流式分片顺序及完成后状态恢复",
  async ({ deliver, emit, p, btn }) => {
    await deliver();
    await expect(btn("上传附件")).toBeDisabled();
    await emit(chunk("FIRST"));
    await emit(chunk("SECOND"));
    await emit(end);
    await expect(p.locator(".message-chunk-text")).toContainText("FIRSTSECOND");
    await expect(btn("上传附件")).toBeEnabled();
  },
);
check(
  "W08",
  "CHAT-03",
  "不同会话的迟到分片不能污染当前输出",
  async ({ deliver, emit, p }) => {
    await deliver();
    await emit(chunk("OTHER_SESSION", "s2"));
    await emit(chunk("OWN_SESSION"));
    await emit(end);
    await expect(p.locator(".message-chunk-text")).toContainText("OWN_SESSION");
    await expect(p.locator("body")).not.toContainText("OTHER_SESSION");
  },
);
check(
  "W09",
  "CHAT-08",
  "生成中加入第二个请求并核对队列关联",
  async ({ p, deliver, click, logs }) => {
    await deliver();
    await p.locator("textarea").fill("NEXT");
    await click("加入待执行队列");
    await expect
      .poll(
        async () =>
          (await logs()).filter((x) => x.type === "enqueueMessage").length,
      )
      .toBe(2);
    const [a, b] = (await logs()).filter((x) => x.type === "enqueueMessage");
    assert.notEqual(a.operationId, b.operationId);
    assert.equal(a.conversationId, b.conversationId);
    assert.equal(b.input.text, "NEXT");
  },
);
check(
  "W10",
  "CHAT-08",
  "同一入队请求失败后保留草稿",
  async ({ p, send, emit }) => {
    const a = await send("draft-A");
    await emit({
      type: "messageQueueOperationResult",
      conversationId: a.conversationId,
      operationId: a.operationId,
      messageId: a.messageId,
      ok: false,
      error: "offline",
    });
    await expect(
      p.getByRole("region", { name: "待发送消息列表" }),
    ).toContainText("draft-A");
    await expect(p.getByRole("button", { name: "重试" })).toBeVisible();
  },
);
check(
  "W11",
  "CHAT-09",
  "队列快照显示并请求继续执行",
  async ({ emit, p, wait }) => {
    await emit({ type: "messageQueueState", queue });
    await expect(p.locator("body")).toContainText("waiting-1");
    await p.getByRole("button", { name: /^继续$/ }).click();
    assert.equal(
      (await wait("resumeMessageQueue")).conversationId,
      "chat-default",
    );
  },
);
for (const [i, source] of ["terminal", "output"].entries())
  check(
    "W" + (12 + i),
    "CTX-03",
    source + " 引用携带来源与独立快照",
    async ({ emit, text, send }) => {
      const data = { source, text: "line-A" };
      await emit({ type: "addContextToInput", ...data });
      await expect(text("line-A")).toBeVisible();
      assert.deepEqual((await send()).input.contextRefs, [data]);
    },
  );
check(
  "W14",
  "CTX-03",
  "移除终端引用后不随请求发送",
  async ({ emit, text, send }) => {
    await emit({
      type: "addContextToInput",
      source: "terminal",
      text: "omit-me",
    });
    await text("×").click();
    assert.deepEqual((await send()).input.contextRefs, []);
  },
);
check(
  "W15",
  "CTX-01",
  "文件引用大小回包后保留路径",
  async ({ emit, wait, send, p }) => {
    const path = "src/示例.ets";
    await emit({ type: "addFileToInput", path });
    const r = await wait("getContextRefSizes");
    await emit({
      type: "contextRefSizes",
      requestId: r.requestId,
      entries: [{ path, bytes: 45 }],
    });
    await expect(p.locator("body")).toContainText("示例.ets");
    assert.deepEqual((await send()).input.fileRefs, [path]);
  },
);
check("W16", "CTX-02", "编辑器文本添加到输入框", async ({ emit, p }) => {
  await emit({ type: "addTextToInput", text: "const demo = 100;" });
  await expect(p.locator("textarea")).toHaveValue(/const demo = 100;/);
});
for (const [i, action] of ["运行", "跳过"].entries())
  check(
    "W" + (17 + i),
    "CHAT-07",
    "工具请求 " + action + " 的请求标识与选项回执",
    async ({ deliver, emit, click, wait, only }) => {
      await deliver();
      await emit({
        type: "permissionRequest",
        sessionId: "s1",
        requestId: "req",
        params: {
          toolCall: { title: "Write demo", toolCallId: "t", kind: "edit" },
          options: [
            { optionId: "yes", name: "Allow", kind: "allow_once" },
            { optionId: "no", name: "Deny", kind: "reject_once" },
          ],
        },
      });
      await click(action);
      const m = await wait("permissionResponse");
      assert.equal(m.requestId, "req");
      if (m.sessionId !== undefined) assert.equal(m.sessionId, "s1");
      assert.equal(m.outcome.outcome, "selected");
      assert.equal(m.outcome.optionId, i ? "no" : "yes");
      await only("permissionResponse");
    },
  );
check(
  "W19",
  "CHAT-07",
  "切换审批模式后忽略旧版本状态",
  async ({ click, text, wait, emit, btn }) => {
    await click("手动审批");
    await text("工作区免审").click();
    const m = await wait("setPermissionMode");
    assert.equal(m.mode, "autoApprove");
    await emit({
      ...m,
      type: "permissionModeState",
      scope: "global",
      version: 4,
    });
    await emit({
      ...m,
      type: "permissionModeState",
      scope: "global",
      mode: "ask",
      version: 2,
    });
    await expect(btn("工作区免审")).toBeVisible();
  },
);
check(
  "W20",
  "CHAT-07",
  "权限变更失败后恢复原模式",
  async ({ click, text, wait, emit, btn, p }) => {
    await click("手动审批");
    await text("工作区免审").click();
    const m = await wait("setPermissionMode");
    await emit({
      type: "permissionModeError",
      requestId: m.requestId,
      errorMessage: "not available",
    });
    await p.waitForFunction(
      () => window.events.at(-1).type === "getPermissionMode",
    );
    const r = await wait("getPermissionMode");
    await emit({
      ...r,
      type: "permissionModeState",
      scope: "global",
      sessionId: "s1",
      mode: "ask",
      version: 3,
    });
    await expect(btn("手动审批")).toBeEnabled();
  },
);
for (const [i, multiple] of [false, true].entries())
  check(
    "W" + (21 + i),
    "CHAT-06",
    multiple ? "多选问题回执保留两项" : "问题未选择前禁用提交，单选后回传答案",
    async ({ deliver, emit, text, btn, click, wait, only }) => {
      await deliver();
      await emit({
        type: "questionAsked",
        sessionId: "s1",
        questionId: "q",
        requestId: "r",
        questions: [
          {
            question: "Continue?",
            multiple,
            options: [{ label: "Yes" }, { label: "No" }],
          },
        ],
      });
      await expect(btn("提交")).toBeDisabled();
      await text("Yes").click();
      if (multiple) await text("No").click();
      await click("提交");
      const a = await wait("questionAnswer");
      assert.equal(a.requestId, "r");
      assert.deepEqual(a.answers, [multiple ? ["Yes", "No"] : ["Yes"]]);
      await only("questionAnswer");
    },
  );
for (const [i, label] of ["元服务生成", "元服务转换", "三方鸿蒙化"].entries())
  check(
    "W" + (23 + i),
    "BIZ-0" + (i + 1),
    "切换入口 " + label + " 核对模式 ID",
    async ({ click, p, wait, modes }) => {
      await click("一多适配");
      await p
        .getByText(i === 2 ? /^三方库?鸿蒙化$/ : label, { exact: true })
        .click();
      assert.equal((await wait("setMode")).modeId, modes[i].id);
    },
  );
check("W26", "BIZ-04", "一多适配输入路由", async ({ send }) =>
  assert.equal((await send()).input.modeId, "harmonyos-multi-device"),
);
check(
  "W27",
  "AGENT-02",
  "重连发出一次重启请求",
  async ({ click, wait, only }) => {
    await click("重连agent");
    await wait("restartAgent");
    await only("restartAgent");
  },
);
check(
  "W28",
  "LOG-01",
  "更多菜单日志和导出动作",
  async ({ click, p, wait, logs }) => {
    for (const [name, id] of [
      [/^基础日志/, "harmonybot.showLog"],
      [/^ACP日志/, "harmonybot.showTraffic"],
    ]) {
      await click("更多");
      await p.getByRole("button", { name }).click();
      await expect
        .poll(async () =>
          (await logs()).some(
            (a) => a.type === "executeCommand" && a.command === id,
          ),
        )
        .toBe(true);
    }
    await click("更多");
    await p.getByRole("button", { name: /^导出会话/ }).click();
    assert.match((await wait("saveMarkdownExport")).content, /Session ID: s1/);
  },
);
check(
  "W29",
  "MODEL-01",
  "模型面板加载三个独立数据源",
  async ({ emit, wait }) => {
    await emit(setting("models"));
    for (const id of ["loadModels", "loadCustomModels", "loadProviderCatalog"])
      await wait(id);
  },
);
async function custom({ emit, click, p }) {
  await emit(setting("models"));
  await click("添加模型");
  await click("自定义模型");
  return (name) => p.getByRole("textbox", { name, exact: true });
}
check("W30", "MODEL-02", "自定义表单必填、密钥遮罩和取消", async (ui) => {
  const field = await custom(ui);
  await expect(ui.btn("保存")).toBeDisabled();
  await field("API Key").fill("fixture");
  await expect(field("API Key")).toHaveAttribute("type", "password");
  await ui.click("显示");
  await expect(field("API Key")).toHaveAttribute("type", "text");
  await ui.click("取消");
  assert(!(await ui.logs()).some((x) => x.type === "saveCustomModel"));
});
check("W31", "MODEL-02", "自定义模型保存请求保留协议与模型 ID", async (ui) => {
  const field = await custom(ui);
  for (const [n, x] of [
    ["名称", "Demo"],
    ["URL", cfg.url],
    ["API Key", "fixture"],
    ["模型", "demo"],
  ])
    await field(n).fill(x);
  await ui.click("保存");
  const m = await ui.wait("saveCustomModel");
  assert.equal(m.model.url, cfg.url);
  assert.equal(m.model.model, "demo");
  assert.equal(m.model.protocol, "openai-compatible");
});
check(
  "W32",
  "MODEL-02",
  "保存后显示新模型，删除回执移除对应项",
  async ({ emit, click, text }) => {
    await emit(setting("models"));
    await click("自定义模型");
    await emit({ type: "customModelsLoaded", models: [cfg] });
    await expect(text(cfg.name)).toBeVisible();
    await emit({ type: "customModelDeleted", id: cfg.id });
    await expect(text(cfg.name)).toBeHidden();
  },
);
check(
  "W33",
  "MODEL-01",
  "供应商选择、必填与保存",
  async ({ emit, click, text, wait, p, btn }) => {
    await emit(setting("models"));
    await emit({ type: "modelsLoaded", models: [] });
    await emit({
      type: "providerCatalogLoaded",
      catalog: {
        providers: [
          {
            id: "fixture",
            name: "Fixture Provider",
            api: cfg.url,
            models: [{ id: "demo", name: "Demo" }],
          },
        ],
        status: "ready",
      },
    });
    await click("添加模型");
    await text("请选择供应商").click();
    await text("Fixture Provider").click();
    await expect(btn("保存")).toBeDisabled();
    await p.getByPlaceholder("请输入 API Key").fill("dummy");
    await click("保存");
    const m = await wait("saveModel");
    assert.equal(m.model.providerId, "fixture");
  },
);
check(
  "W34",
  "AGENT-03",
  "基础配置显示 DevEco、Flutter 和 RN 三组路径",
  async ({ emit, p }) => {
    await emit(setting("agents"));
    await emit({
      type: "agentSettingsLoaded",
      settings: {},
      devEcoWarningDismissed: true,
      systemInfo: { platform: "win32" },
    });
    for (const s of [
      "安装路径",
      "Flutter SDK路径",
      "Pub缓存路径",
      "Pub仓库地址",
      "Flutter存储镜像",
      "CAPI环境变量",
    ])
      await expect(p.locator("body")).toContainText(s);
  },
);
check(
  "W35",
  "SIGN-01",
  "载入关联应用后展示正确包名和应用编号",
  async ({ emit, wait, p }) => {
    await emit(setting("apps"));
    await wait("validateSettingsData");
    await emit({
      type: "settingsDataValidated",
      appExpired: false,
      expiredSigningConfigIds: [],
    });
    await emit({ type: "appInfoLoaded", appInfo: app });
    for (const x of [app.appId, app.appName, app.packageName])
      await expect(p.locator(".settings-app-info")).toContainText(x);
  },
);
check(
  "W36",
  "RELEASE-01",
  "未关联时阻止上架自检并提示",
  async ({ emit, p, btn, wait, logs }) => {
    await emit(setting("apps"));
    await expect(p.locator("body")).toContainText("请选择软件包");
    await btn("提交自检").click();
    assert.match((await wait("showNotification")).message, /先关联应用/);
    assert(!(await logs()).some((x) => x.type === "startSelfCheck"));
  },
);
check(
  "W37",
  "SIGN-02",
  "切换调试签名与发布签名面板",
  async ({ emit, text, p }) => {
    await emit(setting("apps"));
    await text("发布签名").click();
    await expect(p.locator(".settings-app-signing-panel")).toContainText(
      "发布签名",
    );
    await text("调试签名").click();
    await expect(p.locator(".settings-app-signing-panel")).toContainText(
      "调试签名",
    );
  },
);
check(
  "W38",
  "CHAT-03",
  "新建会话后清空已完成的内容",
  async ({ emit, deliver, p, click }) => {
    await deliver();
    await emit(chunk("OLD_REPLY"));
    await emit(end);
    await expect(p.locator("body")).toContainText("OLD_REPLY");
    await click("新建会话");
    await expect(p.locator("body")).not.toContainText("OLD_REPLY");
  },
);
check("W39", "CHAT-04", "分叉失败显示宿主原因", async (ui) => {
  await reply(ui);
  await ui.click("从此处创建副本");
  const m = await ui.wait("forkConversation");
  await ui.emit({
    type: "forkConversationFailed",
    tabId: m.tabId,
    message: "FORK_ERROR",
  });
  await expect(ui.p.locator("body")).toContainText("FORK_ERROR");
});
check(
  "W40",
  "ACCOUNT-01",
  "协议和隐私链接加载配置",
  async ({ emit, p, wait }) => {
    await emit({
      type: "privacyConsentConfig",
      privacyStatementUrl: "https://privacy.invalid",
      termsUrl: "https://terms.invalid",
      clientVersion: "1",
    });
    for (const [label, host] of [
      ["隐私声明", "privacy"],
      ["使用条款", "terms"],
    ])
      await expect(p.getByRole("link", { name: label })).toHaveAttribute(
        "href",
        "https://" + host + ".invalid?clientVersion=1",
      );
  },
);
async function reply(ui) {
  const m = await ui.deliver();
  await ui.emit(chunk("TEST-REPLY"));
  await ui.emit(end);
  await ui.btn("从此处创建副本").waitFor();
  return m;
}
async function card(ui, sign = false) {
  await ui.deliver();
  await ui.emit({
    type: "questionAsked",
    sessionId: "s1",
    requestId: "reqA",
    questionId: "q1",
    questions: [
      {
        question: sign ? "__SETUP_SIGNING_CARD__" : "__SETUP_CLOUD_TEST_CARD__",
        header: "{}",
      },
    ],
  });
  await ui.wait(sign ? "validateSettingsData" : "validateCloudTestApp");
}
async function cloud(ui) {
  await card(ui);
  const data = {
    type: "cloudTestAppValidated",
    valid: true,
    appInfo: {
      appId: app.appId,
      teamId: app.teamId,
      projectId: app.projectId,
      projectPath: "D:/demo",
    },
  };
  await ui.emit(data);
  await ui.wait("loadCloudTestAppList");
  // The card rechecks the association after initializing its project path.
  await ui.p.waitForFunction(
    () =>
      window.events.filter((e) => e.type === "validateCloudTestApp").length ===
      2,
  );
  await ui.emit(data);
  await ui.btn("本地应用包").waitFor();
}
async function signing(ui, appInfo) {
  await card(ui, true);
  await ui.emit({
    type: "settingsDataValidated",
    appExpired: false,
    expiredSigningConfigIds: [],
  });
  await ui.wait("loadAppInfo");
  await ui.emit({ type: "appInfoLoaded", appInfo });
}
for (const [i, action] of ["同意", "拒绝"].entries())
  check(
    "W" + (41 + i),
    "ACCOUNT-01",
    "隐私协议" + action + "与版本传递",
    async ({ emit, click, wait, logs }) => {
      await emit({
        type: "showPrivacyModal",
        unsignedItems: [
          { agrType: 1, country: "CN", version: 42, signTime: 0 },
        ],
      });
      await click(action);
      if (i === 0) {
        const m = await wait("signPrivacy");
        assert.equal(m.items.length, 1);
        assert.equal(m.items[0].version, 42);
      } else {
        await wait("logout");
        assert(!(await logs()).some((e) => e.type === "signPrivacy"));
      }
    },
  );
for (const [i, action] of ["有用", "无用"].entries())
  check(
    "W" + (43 + i),
    "FEEDBACK-01",
    "评价" + action + "绑定当前消息",
    async (ui) => {
      await reply(ui);
      await ui.click(action);
      const m = await ui.wait("codeGenerateFeedbackSubmit");
      assert(m.messageId);
      assert.equal(m.sessionId, "s1");
      assert.equal(m.feedbackType, i ? "unlike" : "like");
      assert.equal(m.feedbackMsg, "confirmed");
      await ui.only("codeGenerateFeedbackSubmit");
    },
  );
check(
  "W45",
  "FEEDBACK-02",
  "投诉配置缺失时显示恢复提示且不提交",
  async (ui) => {
    await reply(ui);
    await ui.click("投诉");
    await ui.wait("loadComplainConfig");
    await expect(ui.p.locator("body")).toContainText("投诉页面配置未加载");
    assert(!(await ui.logs()).some((x) => x.type === "submitComplaint"));
  },
);
for (const [i, action] of ["取消", "撤回"].entries())
  check("W" + (46 + i), "FILE-01", "撤回二次确认选择" + action, async (ui) => {
    const m = await reply(ui);
    await ui.click("撤回");
    await expect(ui.text("撤回该消息？")).toBeVisible();
    await ui.btn(action).last().click();
    if (i === 1) {
      const r = await ui.wait("revert");
      assert.equal(r.sessionId, m.sessionId);
      assert.equal(r.messageId, m.messageId);
    } else {
      await expect(ui.text("撤回该消息？")).toBeHidden();
      assert(!(await ui.logs()).some((x) => x.type === "revert"));
      await expect(ui.text("TEST-REPLY")).toBeVisible();
    }
  });
check("W48", "CHAT-04", "分叉生成独立标签并引用原会话", async (ui) => {
  await reply(ui);
  await ui.click("从此处创建副本");
  const m = await ui.wait("forkConversation");
  assert.equal(m.sessionId, "s1");
  assert(m.tabId && m.tabId !== "chat-default");
});
check("W49", "CHAT-08", "低版本队列快照不覆盖已显示消息", async (ui) => {
  await ui.emit({ type: "messageQueueState", queue });
  await expect(ui.text("waiting-1")).toBeVisible();
  await ui.emit({
    type: "messageQueueState",
    queue: { ...queue, revision: 2, items: [] },
  });
  await ui.p.evaluate(
    () =>
      new Promise((r) =>
        requestAnimationFrame(() => requestAnimationFrame(() => r())),
      ),
  );
  await expect(ui.text("waiting-1")).toBeVisible();
});
check(
  "W50",
  "CTX-01",
  "接收文件路径后校验入队 fileRefs，独立于界面显示",
  async (ui) => {
    await ui.p.locator("textarea").fill("demo");
    await ui.emit({ type: "addFileToInput", path: "Example.ets" });
    const m = await ui.wait("getContextRefSizes");
    assert.deepEqual(m.paths, ["Example.ets"]);
    await ui.emit({
      type: "contextRefSizes",
      requestId: m.requestId,
      entries: [{ path: "Example.ets", bytes: 45 }],
    });
    await ui.click("发送消息");
    assert.deepEqual((await ui.wait("enqueueMessage")).input.fileRefs, [
      "Example.ets",
    ]);
  },
);
for (const [i, [reason, msg]] of [
  ["not_associated", "未关联应用"],
  ["incomplete", "关联应用信息不完整"],
  ["team_invalid", "团队已失效"],
  ["team_query_failed", "检查网络或登录状态"],
].entries())
  check("W" + (51 + i), "CLOUD-01", "云测阻断 · " + msg, async (ui) => {
    await card(ui);
    await ui.emit({ type: "cloudTestAppValidated", valid: false, reason });
    await expect(ui.p.locator("body")).toContainText(msg);
    assert(
      !(await ui.logs()).some((x) =>
        ["submitCloudTestTask", "buildAndUploadCloudTestApp"].includes(x.type),
      ),
    );
  });
check("W55", "CLOUD-01", "应用包列表为空且未选机型不可创建任务", async (ui) => {
  await cloud(ui);
  await ui.emit({
    type: "cloudTestAppListLoaded",
    records: [],
    pageIndex: 1,
    pages: 0,
  });
  await expect(ui.btn("确认提交")).toBeDisabled();
  await ui.click("本地应用包");
  await ui.wait("cloudTestSelectAppFile");
});
check("W56", "CLOUD-01", "应用包列表服务错误出现在卡片", async (ui) => {
  await cloud(ui);
  await ui.emit({
    type: "cloudTestAppListError",
    message: "APP_LIST_UNAVAILABLE",
  });
  await expect(ui.text("APP_LIST_UNAVAILABLE")).toBeVisible();
  await expect(ui.btn("确认提交")).toBeDisabled();
});
check(
  "W57",
  "CLOUD-01",
  "云测触发构建上传并显示同一请求失败原因",
  async (ui) => {
    await cloud(ui);
    await ui.click("构建应用包");
    const m = await ui.wait("buildAndUploadCloudTestApp");
    assert(m.requestId);
    await ui.emit({
      type: "buildAndUploadProgress",
      requestId: m.requestId,
      stage: "failed",
      message: "BUILD_FAILED_01",
    });
    await expect(ui.p.locator("body")).toContainText("BUILD_FAILED_01");
  },
);
check("W58", "SIGN-01", "未关联时展示现有应用和创建应用入口", async (ui) => {
  await signing(ui, null);
  await ui.wait("loadTeamList");
  await ui.wait("scanLocalProjects");
  for (const x of ["已有应用", "新建应用", "请选择应用"])
    await expect(ui.text(x)).toBeVisible();
  assert(!(await ui.logs()).some((x) => x.type === "startSigning"));
});
check("W59", "SIGN-02", "已关联应用的签名卡展示两种用途", async (ui) => {
  await signing(ui, { ...app, projectPath: "D:/demo" });
  for (const x of ["调试签名", "发布签名", app.appName])
    await expect(ui.text(x)).toBeVisible();
});
check("W60", "RELEASE-01", "关联后未选包的自检校验", async (ui) => {
  await ui.emit(setting("apps"));
  await ui.wait("validateSettingsData");
  await ui.emit({ type: "appInfoLoaded", appInfo: app });
  await expect(ui.text(app.appName)).toBeVisible();
  await ui.click("提交自检");
  assert.match((await ui.wait("showNotification")).message, /先选择软件包/);
  assert(!(await ui.logs()).some((x) => x.type === "startSelfCheck"));
});
check("W61", "RELEASE-01", "选择的应用包路径传入自检请求", async (ui) => {
  await ui.emit(setting("apps"));
  await ui.wait("validateSettingsData");
  await ui.emit({ type: "appInfoLoaded", appInfo: app });
  const path = "D:/demo/sample.app";
  await ui.emit({ type: "packageFileSelected", path });
  await expect(ui.text(path)).toBeVisible();
  await ui.click("提交自检");
  assert.equal((await ui.wait("startSelfCheck")).filePath, path);
});
for (const [i, [placeholder, request, response]] of [
  ["输入路径", "validateInstallPath", "installPathValidated"],
  [
    "输入 Flutter SDK 根目录",
    "validateFlutterSdkPath",
    "flutterSdkPathValidated",
  ],
].entries())
  check(
    "W" + (62 + i),
    "PROJECT-02",
    placeholder + "校验失败不保存",
    async (ui) => {
      await ui.emit(setting("agents"));
      await ui.emit({
        type: "agentSettingsLoaded",
        settings: {},
        devEcoWarningDismissed: true,
        systemInfo: { platform: "win32" },
      });
      const box = ui.p.getByPlaceholder(placeholder, { exact: true });
      await box.fill("D:/missing");
      await box.blur();
      const m = await ui.wait(request);
      assert.equal(m.path, "D:/missing");
      await ui.emit({
        ...m,
        type: response,
        valid: false,
        error: "INVALID_PATH_01",
      });
      await expect(ui.p.locator("body")).toContainText("INVALID_PATH_01");
      assert(
        !(await ui.logs()).some(
          (x) => x.type === "saveAgentSetting" && x.value === "D:/missing",
        ),
      );
    },
  );
check("W64", "MODEL-02", "自定义模型开关回传对应配置和目标值", async (ui) => {
  await ui.emit(setting("models"));
  await ui.click("自定义模型");
  await ui.emit({ type: "customModelsLoaded", models: [cfg] });
  const row = ui.p.locator("tr").filter({ hasText: cfg.name });
  await row.locator("label.hbot-toggle").click();
  const m = await ui.wait("toggleCustomModel");
  assert.equal(m.id, cfg.id);
  assert.equal(m.enabled, false);
  await ui.emit({ ...m, type: "customModelToggled" });
  await expect(row.locator("input")).not.toBeChecked();
});
check("W65", "CHAT-03", "切换新会话清空已渲染内容", async (ui) => {
  await reply(ui);
  await ui.emit({ type: "clearChat" });
  await expect(ui.text("TEST-REPLY")).toBeHidden();
});
check("W66", "FILE-02", "导出含真实回放消息的 Markdown", async (ui) => {
  await reply(ui);
  await ui.emit({ type: "exportCurrentSessionMd" });
  const m = await ui.wait("saveMarkdownExport");
  assert.match(m.content, /TEST-REPLY/);
  assert.match(m.defaultFileName, /\.md$/);
});

check("W67", "CHAT-08", "删除待执行项并确认新版队列不再显示", async (ui) => {
  await ui.emit({ type: "messageQueueState", queue });
  await ui.p.getByRole("listitem").hover();
  await ui.click("删除消息");
  const m = await ui.wait("revokeQueuedMessage");
  assert.equal(m.messageId, "m1");
  assert.equal(m.revision, 3);
  await ui.emit({
    type: "messageQueueState",
    queue: { ...queue, revision: 4, items: [] },
  });
  await expect(ui.text("waiting-1")).toBeHidden();
});
check("W68", "CHAT-08", "编辑待执行项读取准确的完整消息", async (ui) => {
  await ui.emit({ type: "messageQueueState", queue });
  await ui.p.getByRole("listitem").hover();
  await ui.click("编辑消息");
  const m = await ui.wait("getQueuedMessage");
  assert.equal(m.messageId, "m1");
  assert.equal(m.sessionId, "s1");
});
check("W69", "CHAT-09", "追加至正在运行的轮次携带预期 turnId", async (ui) => {
  await ui.deliver();
  await ui.emit({
    type: "messageQueueState",
    queue: {
      ...queue,
      paused: false,
      activeTurnId: "turn1",
      activeItem: {
        messageId: "active",
        turnId: "turn1",
        status: "running",
        preview: "demo",
        attachmentCount: 0,
        canSteer: false,
      },
      items: [{ ...queue.items[0], canSteer: true }],
    },
  });
  await ui.p.getByRole("listitem").last().hover();
  await ui.click("立即");
  const m = await ui.wait("steerQueuedMessage");
  assert.equal(m.messageId, "m1");
  assert.equal(m.expectedTurnId, "turn1");
});
check(
  "W70",
  "MODEL-01",
  "模型列表更新后选择新模型并传递会话标识",
  async (ui) => {
    await ui.emit({
      type: "modelsUpdate",
      sessionId: "s1",
      models: {
        currentModelId: "demo/fake",
        availableModels: [
          { modelId: "demo/fake", name: "Demo Flash" },
          { modelId: "demo/other", name: "Demo Other" },
        ],
      },
    });
    await ui.click("Demo Flash");
    await ui.text("Demo Other").click();
    const m = await ui.wait("setModel");
    assert.equal(m.modelId, "demo/other");
    assert.equal(m.sessionId, "s1");
  },
);
check("W71", "RELEASE-01", "上架自检软件包选择器派发选包请求", async (ui) => {
  await ui.emit(setting("apps"));
  await ui.wait("validateSettingsData");
  await ui.emit({ type: "appInfoLoaded", appInfo: app });
  await ui.text("请选择软件包").click();
  await ui.wait("selectPackageFile");
});
check("W72", "MODEL-02", "自定义添加流程输入格式错误时阻止保存", async (ui) => {
  const field = await custom(ui);
  for (const [n, x] of [
    ["名称", "Demo"],
    ["URL", "missing-protocol"],
    ["API Key", "fixture"],
    ["模型", "demo"],
  ])
    await field(n).fill(x);
  if (await ui.btn("保存").isEnabled()) await ui.click("保存");
  await ui.p.evaluate(
    () =>
      new Promise((r) =>
        requestAnimationFrame(() => requestAnimationFrame(() => r())),
      ),
  );
  assert(!(await ui.logs()).some((e) => e.type === "saveCustomModel"));
  await expect(field("URL")).toHaveValue("missing-protocol");
});

async function run() {
  const browser = await chromium.launch({ channel: "msedge", headless: true });
  const results = [];
  try {
    for (const { id, group, name, fn, how } of sets) {
      if (
        process.env.SUITE_SMOKE === "1" &&
        !["W05", "W15", "W33"].includes(id)
      )
        continue;
      let ui;
      const record = { id, group, name, pass: false };
      try {
        ui = await boot(browser, how);
        const { p, logs } = ui;
        const btn = (name) => p.getByRole("button", { name, exact: true }),
          text = (name) => p.getByText(name, { exact: true });
        const only = async (t) =>
          assert.equal((await logs()).filter((e) => e.type === t).length, 1);
        await fn({ ...ui, btn, text, only });
        assert.deepEqual(ui.errors, []);
        record.pass = true;
      } catch (e) {
        record.error = e.message.slice(0, 520);
      } finally {
        if (ui) {
          record.sent = [...new Set((await ui.logs()).map((x) => x.type))];
          record.injected = [...new Set(ui.incoming)];
          const video = ui.p.video();
          if (video && !ui.p.isClosed()) await ui.p.waitForTimeout(1000);
          await ui.p.context().close();
          if (video && process.env.SUITE_VIDEO_DIR) {
            try {
              await video.saveAs(
                require("node:path").join(
                  process.env.SUITE_VIDEO_DIR,
                  id + ".webm",
                ),
              );
              await video.delete();
            } catch {
              record.videoError = true;
              process.exitCode = 1;
            }
          }
        }
      }
      results.push(record);
      console.log(
        id,
        record.pass ? "PASS" : "FAIL",
        name,
        record.error?.slice(0, 90) || "",
      );
    }
  } finally {
    await browser.close();
    fs.writeFileSync(
      process.env.SUITE_WEB_JSON || outputs.audit + "/web-results.json",
      JSON.stringify(results, null, 2),
    );
  }
  outputs.updateIndex();
  if (results.some((x) => !x.pass)) process.exitCode = 1;
}
run().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
