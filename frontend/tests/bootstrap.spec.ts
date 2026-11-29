import { expect, test } from "@playwright/test";

test("login scaffold fits the viewport and exposes no credential submission", async ({
  page,
}) => {
  await page.goto("/");
  await expect(page).toHaveURL(/\/login$/);
  await expect(
    page.getByRole("heading", { name: "Acesso da empresa" }),
  ).toBeVisible();
  await expect(page.getByLabel("E-mail")).toBeDisabled();
  await expect(page.getByLabel("Senha")).toBeDisabled();
  await expect(
    page.getByText("O login estará disponível", { exact: false }),
  ).toBeVisible();
  await expect(page.locator("form")).toHaveCount(0);
  await page.keyboard.press("Tab");
  await expect(
    page.getByRole("link", { name: "Ir para o acesso da empresa" }),
  ).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(page.locator("#acesso")).toBeFocused();
  const contentWidth = await page.evaluate(
    () => document.documentElement.scrollWidth,
  );
  expect(contentWidth).toBeLessThanOrEqual(page.viewportSize()!.width);
});

test("browser reaches database readiness on its own origin", async ({
  page,
}) => {
  await page.goto("/login");
  const result = await page.evaluate(async () => {
    const response = await fetch("/api/v1/health/ready");
    return { status: response.status, body: await response.json() };
  });
  expect(result).toEqual({ status: 200, body: { status: "ok" } });
});
