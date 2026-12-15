import { type Page, type TestInfo } from "@playwright/test";
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";

export async function record(page: Page, info: TestInfo, rightFraction = 1) {
  const dir = info.outputPath("runtime", "capture");
  fs.mkdirSync(dir, { recursive: true });
  const session = await page.context().newCDPSession(page);
  const frames: number[] = [];
  session.on("Page.screencastFrame", ({ data, sessionId }) => {
    fs.writeFileSync(
      path.join(dir, frames.length + ".jpg"),
      Buffer.from(data, "base64"),
    );
    frames.push(performance.now());
    void session.send("Page.screencastFrameAck", { sessionId }).catch(() => {});
  });
  await session.send("Page.startScreencast", {
    format: "jpeg",
    quality: 92,
    everyNthFrame: 1,
  });
  await new Promise((r) => setTimeout(r, 1500));
  return async () => {
    await new Promise((r) => setTimeout(r, 2200));
    await session.send("Page.stopScreencast");
    const end = performance.now();
    if (!frames.length) throw Error("No video frames");
    const list = frames
      .map(
        (t, i) =>
          "file " + i + ".jpg\nduration " + ((frames[i + 1] ?? end) - t) / 1000,
      )
      .join("\n");
    fs.writeFileSync(
      path.join(dir, "frames.txt"),
      list + "\nfile " + (frames.length - 1) + ".jpg\n",
    );
    const id = info.title.split(" ")[0];
    const title = info.title.replace("UI-02 快捷键", "UI-02 Ctrl+Shift+A ");
    fs.writeFileSync(path.join(dir, "title.txt"), title);
    const target = info.outputPath(id + ".mp4");
    const crop =
      rightFraction < 1
        ? `crop=min(iw\\,ceil(iw*${rightFraction}/2)*2):ih:0:0,`
        : "";
    const filter =
      crop +
      "fps=20,pad=ceil(iw/2)*2:ceil(ih/2)*2+54:0:54:color=0x11243a,drawtext=fontfile='C\\:/Windows/Fonts/msyh.ttc':textfile=title.txt:fontsize=24:fontcolor=white:x=22:y=13";
    const res = spawnSync(
      "ffmpeg",
      [
        "-loglevel",
        "error",
        "-y",
        "-f",
        "concat",
        "-i",
        "frames.txt",
        "-vf",
        filter,
        "-c:v",
        "libx264",
        "-preset",
        "veryfast",
        "-crf",
        "17",
        "-pix_fmt",
        "yuv420p",
        "-movflags",
        "+faststart",
        target,
      ],
      { cwd: dir, encoding: "utf8", timeout: 30000 },
    );
    if (res.status !== 0) throw res.error || Error(res.stderr);
    if (process.env.SUITE_VIDEO_DIR) {
      const name = process.env.SUITE_CLIP || id;
      fs.copyFileSync(
        target,
        path.join(process.env.SUITE_VIDEO_DIR, name + ".mp4"),
      );
    }
    await info.attach(id, { path: target, contentType: "video/mp4" });
  };
}
