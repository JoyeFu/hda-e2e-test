const fs = require("node:fs"),
  path = require("node:path"),
  { pathToFileURL } = require("node:url"),
  { chromium } = require("playwright");
(async () => {
  const folder = path.resolve(process.argv[2]);
  const b = await chromium.launch({ channel: "msedge" });
  try {
    const p = await b.newPage();
    const data = JSON.parse(
      fs.readFileSync(path.join(folder, "results.json"), "utf8"),
    );
    await p.goto(pathToFileURL(path.join(folder, "index.html")).href);
    const buttons = p.locator("nav button");
    if ((await buttons.count()) !== data.rows.length)
      throw Error("报告条目缺失");
    for (const [i, r] of data.rows.entries()) {
      if (r.missing) throw Error("缺失录像 " + r.id);
      if (!r.clip) continue;
      await buttons.nth(i).click();
      await p.waitForFunction(
        (clip) => {
          const v = document.querySelector("video");
          return (
            v.currentSrc.endsWith(clip) && v.readyState >= 1 && v.videoWidth > 0
          );
        },
        r.clip,
        { timeout: 5000 },
      );
      console.log(
        r.id,
        await p
          .locator("video")
          .evaluate((v) => [v.videoWidth, v.videoHeight, v.duration]),
      );
    }
    await p.locator("select").selectOption({ label: "未通过" });
    if (
      (await buttons.count()) !==
      data.rows.filter((x) => !x.pass && !x.skipped).length
    )
      throw Error("筛选结果不符");
    console.log("报告校验通过");
  } finally {
    await b.close();
  }
})().catch((e) => {
  console.error(e.message);
  process.exitCode = 1;
});
