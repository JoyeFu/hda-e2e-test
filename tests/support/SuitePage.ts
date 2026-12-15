import { type Page, expect } from "@playwright/test";
export class SuitePage {
  constructor(readonly page: Page) {}
  static async open(page: Page) {
    const suite = new SuitePage(page);
    await suite.tab.click();
    await suite.ready();
    return suite;
  }
  get tab() {
    return this.page.getByRole("tab", {
      name: "HarmonyOS Developer Suite",
      exact: true,
    });
  }
  get view() {
    return this.page
      .frameLocator("iframe.webview")
      .frameLocator('iframe#active-frame[title="HarmonyOS Developer Suite"]');
  }
  button(name: string) {
    return this.view.getByRole("button", { name, exact: true });
  }
  async ready() {
    await expect(
      this.view.getByRole("heading", { name: "HarmonyOS开发者助手" }),
    ).toBeVisible({ timeout: 20000 });
    await expect(this.button("华为账号登录")).toBeEnabled();
  }
}
