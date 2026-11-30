import { expect, type Locator, type Page } from "@playwright/test";

export async function fit(page: Page) {
  await expect
    .poll(() => page.evaluate(() => document.documentElement.scrollWidth))
    .toBeLessThanOrEqual(page.viewportSize()!.width);
}

export async function capture(
  page: Page,
  screen: string,
  name: string,
  section?: Locator,
) {
  await fit(page);
  if (process.env.E2E_CAPTURE !== "1") return;
  const options = {
    path: `/tmp/retorna-screens/${screen}-${name}.png`,
    animations: "disabled" as const,
  };
  await page.evaluate(() => document.fonts.ready.then(() => undefined));
  if (section) await section.screenshot(options);
  else await page.screenshot({ ...options, fullPage: true });
}
