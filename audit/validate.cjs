const outputs = require("../scripts/artifacts.cjs");
outputs.prepare();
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
      require("node:url").pathToFileURL(path.resolve(outputs.auditIndex)).href,
    );
    assert.equal(await page.locator("nav button").count(), 7);
    await page.locator("select").selectOption({ label: "全部" });
    const tables = await page.evaluate(() => tabs);
    assert.equal(
      await page.locator("tbody tr").count(),
      tables["测试结果"].length - 1,
    );
    for (const [n, rows] of Object.entries(tables).slice(1)) {
      const total = rows.length - 1;
      assert.ok(total > 0, n);
      await page.getByRole("button", { name: n, exact: true }).click();
      assert.equal(await page.locator("tbody tr").count(), total, n);
    }
    await page.locator("input").fill("harmonybot.addToChat");
    const matches = tables["有效基线"]
      .slice(1)
      .filter((row) =>
        row.join(" ").toLowerCase().includes("harmonybot.addtochat"),
      );
    assert.equal(await page.locator("tbody tr").count(), matches.length);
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
