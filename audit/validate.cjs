const { chromium } = require("playwright"),
  assert = require("node:assert/strict"),
  path = require("node:path");
(async () => {
  const browser = await chromium.launch({ channel: "msedge" });
  try {
    const page = await browser.newPage({
      viewport: { width: 1350, height: 900 },
    });
    const errors = [];
    page.on("pageerror", (e) => errors.push(e.message));
    await page.goto(
      require("node:url").pathToFileURL(path.resolve("audit/report/index.html"))
        .href,
    );
    assert.equal(await page.locator("nav button").count(), 7);
    await page.locator("select").selectOption({ label: "全部" });
    assert.equal(await page.locator("tbody tr").count(), 89);
    for (const [n, total] of [
      ["业务场景", 52],
      ["命令注册", 31],
      ["四向消息", 327],
      ["补充场景", 18],
      ["业务验收", 132],
      ["有效基线", 175],
    ]) {
      await page.getByRole("button", { name: n, exact: true }).click();
      assert.equal(await page.locator("tbody tr").count(), total, n);
    }
    await page.locator("input").fill("harmonybot.addToChat");
    assert.equal(await page.locator("tbody tr").count(), 9);
    await page.getByRole("button", { name: "测试结果" }).click();
    assert.deepEqual(errors, []);
    console.log(
      "Report validated",
      await page.locator("section").innerText(),
      await page.locator("#count").innerText(),
    );
  } finally {
    await browser.close();
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
