const outputs = require("../scripts/artifacts.cjs");
const fs = require("node:fs");
const path = require("node:path");
// Keep only case metadata. Raw Playwright errors may contain account details.
module.exports = class AuthReporter {
  rows = [];
  onTestEnd(test, result) {
    const [id, ...title] = test.title.split(" ");
    this.rows.push({
      id,
      name: title.join(" "),
      file: path.basename(test.location.file),
      status: result.status,
      reason: test.annotations.find((a) => a.type === "skip")?.description,
      video: test.annotations.some((a) => a.type === "safeVideo"),
    });
  }
  onEnd(result) {
    if (!process.env.SUITE_LOGIN_PIPE) return;
    const summary = { status: result.status, rows: this.rows };
    console.log("AUTH_RESULTS " + JSON.stringify(summary));
    const dest =
      process.env.SUITE_AUTH_JSON ||
      path.resolve(outputs.auth, process.env.SUITE_AUTH_MODE + ".json");
    fs.mkdirSync(path.dirname(dest), { recursive: true });
    fs.writeFileSync(dest, JSON.stringify(summary, null, 2));
    outputs.updateIndex();
  }
};
