const outputs = require("../scripts/artifacts.cjs");
const fs = require("node:fs"),
  path = require("node:path"),
  crypto = require("node:crypto");
const net = require("node:net");
const { spawnSync, spawn } = require("node:child_process");
const { chromium } = require("playwright");
const dir = path.resolve(".runtime", "auth");
const exe = path.join(dir, "Open.exe");
const mode = process.argv[2];
if (process.env.DEBUG || process.env.PWDEBUG || process.env.NODE_DEBUG)
  throw Error("登录流程请关闭调试日志");
const { root: ext } = require("../scripts/extension.cjs").target();
const cfg = JSON.parse(fs.readFileSync(path.join(ext, "package.json"), "utf8"))
  .contributes.configuration.properties["harmonybot.oAuthConfig"].default;
const name = "suite-login-" + crypto.randomUUID();
const pipe = "\\\\.\\pipe\\" + name;
function approved(raw) {
  try {
    const u = new URL(raw),
      q = u.searchParams;
    return (
      u.origin + u.pathname ===
        "https://oauth-login.cloud.huawei.com/oauth2/v3/authorize" &&
      !u.username &&
      !u.password &&
      !u.hash &&
      q.get("client_id") === cfg.clientId &&
      q.get("redirect_uri") === "http://localhost:12306" &&
      q.get("scope") === cfg.scope &&
      q.get("response_type") === "code" &&
      q.get("access_type") === "offline" &&
      /^[a-f0-9]{64}$/.test(q.get("state") || "") &&
      [...q].length === 6
    );
  } catch {
    return false;
  }
}
const trusted = (url) => {
  try {
    const u = new URL(url);
    return (
      u.protocol === "https:" &&
      !u.port &&
      !u.username &&
      !u.password &&
      /^oauth-login\.cloud\.huawei\.com$/.test(u.hostname)
    );
  } catch {
    return false;
  }
};
function load(dummyDir) {
  const script = fs
    .readFileSync(path.resolve("auth/read.ps1.txt"), "utf8")
    .replace(
      "$env:LOCALAPPDATA",
      dummyDir ? "$env:E2E_DUMMY_DIR" : "$env:LOCALAPPDATA",
    );
  const r = spawnSync(
    "powershell.exe",
    ["-NoProfile", "-NonInteractive", "-Command", script],
    {
      encoding: "utf8",
      windowsHide: true,
      stdio: ["ignore", "pipe", "ignore"],
    },
  );
  if (r.status !== 0) return null;
  return JSON.parse(r.stdout);
}
async function signIn(page, provider = load, dry = false) {
  await page
    .locator("input[type=password]:visible")
    .first()
    .waitFor({ timeout: 30000 });
  if (!trusted(page.url())) return false;
  await page
    .getByText("授权并登录", { exact: true })
    .first()
    .waitFor({ timeout: 8000 });
  if (
    !(await page
      .locator("body")
      .innerText()
      .then((t) => t.includes("HarmonyOS开发者助手")))
  )
    return false;
  const creds = dry ? {} : provider();
  if (!creds) return false;
  // One synchronous DOM operation bound to the current document. Never retry submission.
  return page.evaluate(
    async ({ user, password, dry }) => {
      if (
        location.protocol !== "https:" ||
        location.port ||
        !/^oauth-login\.cloud\.huawei\.com$/.test(location.hostname)
      )
        return false;
      if (!document.body.innerText.includes("HarmonyOS开发者助手"))
        return false;
      const visible = (e) =>
        !!(
          e.getClientRects().length &&
          getComputedStyle(e).visibility !== "hidden" &&
          !e.disabled &&
          !e.readOnly
        );
      const inputs = [...document.querySelectorAll("input")].filter(visible);
      const users = inputs.filter(
        (e) =>
          ["text", "email", "tel"].includes(e.type) &&
          /帐号|账号|邮箱|手机号|邮件|account|phone|email|username/i.test(
            [
              e.autocomplete,
              e.placeholder,
              e.id,
              e.name,
              e.getAttribute("aria-label"),
            ].join(" "),
          ),
      );
      const passes = inputs.filter((e) => e.type === "password");
      const buttons = [
        ...document.querySelectorAll("button,span,[role=button]"),
      ].filter(
        (e) =>
          e.textContent.trim() === "授权并登录" &&
          e.getClientRects().length &&
          !e.querySelector("span"),
      );
      if (
        users.length !== 1 ||
        passes.length !== 1 ||
        buttons.length !== 1 ||
        users[0].value ||
        passes[0].value
      )
        return false;
      if (dry) return true;
      if (!user || !password) return false;
      for (const [el, v] of [
        [users[0], user],
        [passes[0], password],
      ]) {
        Object.getOwnPropertyDescriptor(
          HTMLInputElement.prototype,
          "value",
        ).set.call(el, v);
        el.dispatchEvent(new Event("input", { bubbles: true }));
        el.dispatchEvent(new Event("change", { bubbles: true }));
      }
      await new Promise((r) => requestAnimationFrame(r));
      if (
        !buttons[0].isConnected ||
        users[0].value !== user ||
        passes[0].value !== password ||
        !visible(buttons[0]) ||
        inputs.some((e) => e.type === "checkbox" && !e.checked)
      )
        return false;
      buttons[0].click();
      return true;
    },
    { ...creds, dry },
  );
}
async function main() {
  if (
    ![
      "context",
      "models",
      "check",
      "reuse",
      "login",
      "test",
      "handoff",
      "preview",
      "selftest",
    ].includes(mode)
  )
    throw Error();
  const args = process.argv.slice(3);
  if (args.length && (args.length !== 2 || !["-g", "--grep"].includes(args[0])))
    throw Error("仅支持 -g 筛选");
  if (mode === "test") {
    // Complete authorization once. Each subsequent case only reuses the profile.
    const login = spawnSync(process.execPath, [__filename, "login"], {
      stdio: "inherit",
      env: { ...process.env, SUITE_AUTH_JSON: "" },
    });
    if (login.status !== 0) {
      process.exitCode = login.status ?? 1;
      return;
    }
  }
  fs.mkdirSync(dir, { recursive: true });
  const compile = spawnSync(
    path.join(
      process.env.WINDIR,
      "Microsoft.NET/Framework64/v4.0.30319/csc.exe",
    ),
    ["/nologo", "/target:winexe", "/out:" + exe, path.resolve("auth/Open.cs")],
    { stdio: "inherit" },
  );
  if (compile.status !== 0) throw Error();
  const env = {
    ...process.env,
    SUITE_LOGIN_PIPE: name,
    SUITE_AUTH_MODE: mode === "test" ? "reuse" : mode,
    RECORD: "0",
  };
  if (
    process.env.SUITE_RECORD_AUTH === "1" &&
    ["reuse", "context"].includes(mode)
  ) {
    env.SUITE_VIDEO_DIR = path.resolve(outputs.recordings, "auth-" + Date.now());
    fs.mkdirSync(env.SUITE_VIDEO_DIR, { recursive: true });
    console.log("登录态用例录像目录", env.SUITE_VIDEO_DIR);
  }
  let browser,
    done = false,
    opened = false;
  const server = net.createServer((socket) => {
    let raw = "";
    socket.setTimeout(4000, () => socket.destroy());
    socket.on("error", () => {});
    socket.on("data", (d) => {
      raw += d;
      if (raw.length > 16384) socket.destroy();
    });
    socket.on("end", async () => {
      if (done || opened || !approved(raw)) return;
      opened = true;
      if (mode === "handoff") {
        fs.writeFileSync(path.join(dir, name + ".ok"), "ok");
        return;
      }
      if (mode === "selftest") {
        console.log("OAuth opener OK");
        server.close();
        return;
      }
      try {
        browser = await chromium.launch({ channel: "msedge", headless: false });
        if (done) {
          await browser.close();
          return;
        }
        const page = await browser.newPage();
        await page.goto(raw, { waitUntil: "domcontentloaded" });
        if (mode === "preview") {
          if (await signIn(page, null, true)) {
            console.log(
              "授权应用、账号框、密码框和授权按钮均匹配，未输入凭据。",
            );
            fs.writeFileSync(path.join(dir, name + ".ok"), "ok");
          }
          return;
        }
        if (
          fs.existsSync(
            path.join(process.env.LOCALAPPDATA, "HarmonySuiteE2E/login.xml"),
          )
        ) {
          console.log(
            (await signIn(page))
              ? "已尝试提交一次。"
              : "未自动提交，请在独立 Edge 内手动完成。",
          );
        }
      } catch (e) {
        if (mode === "preview") console.log(e.name);
        console.log("未能自动提交，请检查独立 Edge 窗口。");
      }
    });
  });
  await new Promise((ok, no) => server.once("error", no).listen(pipe, ok));
  server.unref();
  if (mode === "selftest") {
    const assert = require("node:assert/strict");
    const tmp = fs.mkdtempSync(path.join(dir, "dummy-"));
    const previous = process.env.E2E_DUMMY_DIR;
    try {
      process.env.E2E_DUMMY_DIR = tmp;
      const fakeScript = fs
        .readFileSync("auth/configure.ps1", "utf8")
        .replace("$env:LOCALAPPDATA", "$env:E2E_DUMMY_DIR")
        .replace(/\$user=Read-Host.*/, "$user='demo-account'")
        .replace(
          /\$secret=Read-Host.*/,
          "$secret=ConvertTo-SecureString 'offline-only-78!' -AsPlainText -Force",
        );
      const run = spawnSync(
        "powershell.exe",
        ["-NoProfile", "-NonInteractive", "-Command", fakeScript],
        { stdio: ["ignore", "ignore", "inherit"] },
      );
      assert.equal(run.status, 0);
      const dummy = load(tmp);
      assert(
        dummy?.user === "demo-account" &&
          dummy?.password === "offline-only-78!",
      );
      console.log("Local credential round trip OK");
    } finally {
      if (previous === undefined) delete process.env.E2E_DUMMY_DIR;
      else process.env.E2E_DUMMY_DIR = previous;
      assert.equal(
        path.dirname(fs.realpathSync(tmp)).toLowerCase(),
        fs.realpathSync(dir).toLowerCase(),
      );
      fs.rmSync(tmp, {
        recursive: true,
        force: true,
        maxRetries: 6,
        retryDelay: 150,
      });
    }
    const u = new URL(cfg.authUrl);
    u.search = new URLSearchParams({
      client_id: cfg.clientId,
      scope: cfg.scope,
      redirect_uri: cfg.redirectUri,
      state: "1".repeat(64),
      response_type: "code",
      access_type: "offline",
    });
    assert(approved(u.href));
    assert(!approved(u.href + "&state=x"));
    assert(!approved(u.href.replace("cloud.huawei.com", "example.org")));
    assert(trusted("https://oauth-login.cloud.huawei.com/"));
    assert(!trusted("https://oauth-login.cloud.huawei.com.example.org/"));
    const fake = await chromium.launch({ channel: "msedge", headless: true });
    try {
      const p = await fake.newPage();
      await p.route("**/*", (r) =>
        r.fulfill({
          contentType: "text/html",
          body: "<meta charset=utf-8>HarmonyOS开发者助手<input name=username><input type=password><button onclick=\u0022document.title=String(1+Number(document.title))\u0022>授权并登录</button>",
        }),
      );
      await p.goto("https://oauth-login.cloud.huawei.com/");
      const mock = () => ({ user: "example", password: "dummy" });
      assert(await signIn(p, mock));
      assert.equal(await p.title(), "1");
      assert.equal(await signIn(p, mock), false);
      await p.goto("https://example.org/");
      assert.equal(
        await signIn(p, () => {
          throw Error("unexpected credential read");
        }),
        false,
      );
      console.log("Offline form OK");
    } finally {
      await fake.close();
    }
    const timer = setTimeout(() => {
      server.close();
      process.exitCode = 1;
    }, 5000);
    server.once("close", () => clearTimeout(timer));
    spawn(exe, [u.href], { env });
    return;
  }
  console.log(
    "独立登录环境。请在 Edge 中完成必要的验证码、授权确认及插件协议。",
  );
  const job = spawn(
    process.execPath,
    [
      "node_modules/@playwright/test/cli.js",
      "test",
      "-c",
      "auth.config.ts",
      ...args,
    ],
    { env, stdio: "inherit" },
  );
  job.on("exit", async (code) => {
    done = true;
    server.close();
    await browser?.close().catch(() => {});
    process.exitCode = code ?? 1;
  });
}
main().catch((e) => {
  if (mode === "selftest") console.error(e);
  console.error("登录启动失败，请检查本机环境和插件路径。");
  process.exitCode = 1;
});
