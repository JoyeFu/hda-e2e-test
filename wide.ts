import type { Page } from "@playwright/test";

export async function widenAssistant(page: Page) {
  const sidebar = page.locator(".part.sidebar:visible");
  const bounds = async () =>
    sidebar.evaluate((el) => {
      const r = el.getBoundingClientRect();
      const handles = Array.from(
        document.querySelectorAll(".monaco-sash.vertical"),
      )
        .map((x) => x.getBoundingClientRect())
        .filter(
          (s) =>
            s.height > r.height * 0.55 &&
            s.width > 0 &&
            Math.abs(s.left + s.width / 2 - r.right) < 9,
        );
      return {
        right: r.right,
        width: r.width,
        viewport: innerWidth,
        x: handles.length ? handles[0].left + handles[0].width / 2 : r.right,
        y: r.top + r.height * 0.47,
      };
    });
  const before = await bounds();
  const target = Math.min(1040, Math.floor(before.viewport * 0.69));
  if (before.width < target - 5) {
    await page.mouse.move(before.x, before.y);
    await page.mouse.down();
    try {
      await page.mouse.move(before.x + target - before.width, before.y, {
        steps: 24,
      });
    } finally {
      await page.mouse.up();
    }
    await page.mouse.move(12, 12);
    await page.waitForTimeout(450);
  }
  const after = await bounds();
  if (after.width < Math.min(target * 0.8, 690))
    throw Error("侧栏未充分展开，停止录制");
  return Math.min(1, (after.right + 6) / after.viewport);
}
