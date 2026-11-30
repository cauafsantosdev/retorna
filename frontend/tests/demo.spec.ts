import { expect, test, type Page } from "@playwright/test";
import { capture, fit } from "./visual";

async function checkZoomReflow(page: Page) {
  const viewport = page.viewportSize()!;
  if (viewport.width !== 1280) return;
  await page.setViewportSize({ width: 640, height: 360 });
  await fit(page);
  await page.setViewportSize(viewport);
}

test("inspect the landing, seeded workspace and public portal at each resolution", async ({
  page,
  browser,
  baseURL,
}, info) => {
  const password = process.env.E2E_PASSWORD;
  const showcase = process.env.E2E_SHOWCASE_PATH;
  if (!password || !showcase)
    throw new Error("Ambiente de demonstração indisponível.");
  test.setTimeout(60_000);

  const externalRequests: string[] = [];
  await page.route("**/*", (route) => {
    const origin = new URL(route.request().url()).origin;
    if (origin === baseURL) return route.continue();
    externalRequests.push(origin);
    return route.abort();
  });
  await page.goto("/");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(
    "Do serviço de hoje à próxima manutenção.",
  );
  await page.keyboard.press("Tab");
  await expect(
    page.getByRole("link", { name: "Ir ao conteúdo" }),
  ).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(page.getByRole("main")).toBeFocused();
  await expect(
    page.getByRole("img", { name: /notebook aberto/ }),
  ).toBeVisible();
  const plans = page.getByRole("region", { name: "Planos propostos" });
  await expect(
    plans.getByRole("article").filter({ hasText: "Starter" }),
  ).toContainText(/R\$ 79\s*\/mês/);
  await expect(
    plans.getByRole("article").filter({ hasText: "Pro" }),
  ).toContainText(/R\$ 149\s*\/mês/);
  await expect(
    plans.getByRole("article").filter({ hasText: "Enterprise" }),
  ).toContainText("Sob consulta");
  await expect(plans).toContainText("A partir de R$ 49/mês");
  await expect(page.getByText(/R\$\s*599|admin@/)).toHaveCount(0);
  await capture(page, info.project.name, "landing");
  await checkZoomReflow(page);

  await page.getByRole("link", { name: "Acessar demonstração" }).click();
  await expect(page).toHaveURL(/\/login$/);
  await capture(page, info.project.name, "login");
  await page
    .getByLabel("E-mail", { exact: true })
    .fill("atendimento@oficina-horizonte.example.com");
  await page.getByLabel("Senha", { exact: true }).fill(password);
  await page.getByRole("button", { name: "Entrar", exact: true }).click();
  await expect(page).toHaveURL(/\/dashboard$/);
  await page.goto("/dashboard?period=90");
  await expect(
    page.getByRole("heading", { name: "Olá, Atendimento Horizonte" }),
  ).toBeVisible();
  await expect(
    page.getByText("Faturamento gerencial", { exact: true }),
  ).toBeVisible();
  await expect(page.locator(".recharts-surface").first()).toBeVisible();
  await capture(page, info.project.name, "painel");
  await checkZoomReflow(page);

  const menu = page.getByRole("button", { name: "Abrir menu" });
  if (await menu.isVisible()) {
    await menu.click();
    const drawer = page.getByRole("dialog", { name: "Menu da empresa" });
    await expect(drawer).toBeVisible();
    await expect(
      drawer.getByRole("button", { name: "Fechar menu" }),
    ).toBeFocused();
    await capture(page, info.project.name, "menu");
    await page.keyboard.press("Escape");
    await expect(drawer).toBeHidden();
    await expect(menu).toBeFocused();
    await menu.click();
  }
  await page
    .getByRole("navigation", { name: "Navegação principal" })
    .getByRole("link", { name: "Clientes", exact: true })
    .click();
  const narrow = page.viewportSize()!.width < 768;
  await expect(
    narrow
      ? page.getByRole("list", { name: "Clientes" })
      : page.getByRole("table"),
  ).toBeVisible();
  await capture(page, info.project.name, "clientes");
  for (const [path, heading] of [
    ["equipamentos", "Equipamentos"],
    ["catalogo", "Catálogo"],
  ]) {
    await page.goto(`/${path}`);
    await expect(page.getByRole("heading", { name: heading })).toBeVisible();
    await capture(page, info.project.name, path);
  }

  const agenda = await page.goto("/recorrencia");
  expect(agenda?.headers()["cache-control"]).toContain("no-store");
  expect(agenda?.headers()["referrer-policy"]).toBe("same-origin");
  expect(agenda?.headers()["x-robots-tag"]).toBe("noindex");
  await expect(
    page.getByRole("heading", { name: "Agenda de retornos" }),
  ).toBeVisible();
  await capture(page, info.project.name, "recorrencia");
  await checkZoomReflow(page);

  const notifications = await page.goto("/notificacoes");
  expect(notifications?.headers()["cache-control"]).toContain("no-store");
  expect(notifications?.headers()["referrer-policy"]).toBe("same-origin");
  expect(notifications?.headers()["x-robots-tag"]).toBe("noindex");

  await page.goto("/ordens?q=Bancada+Demo");
  await page
    .getByRole("link", { name: /OS-.*Diagnóstico de notebook/ })
    .click();
  await expect(page.getByRole("heading", { name: /Ordem OS-/ })).toBeVisible();
  await expect(
    page.getByText("Orçamento enviado", { exact: true }),
  ).toBeVisible();
  await expect(page.getByText(/1 de 3 concluídos/)).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Iniciar execução" }),
  ).toBeDisabled();
  await page
    .getByRole("navigation", { name: "Seções da OS" })
    .getByRole("link", { name: "Evidências" })
    .click();
  await expect(
    page.getByRole("heading", { name: "Evidências da OS" }),
  ).toBeFocused();
  await expect(page.getByRole("button", { name: "Tirar foto" })).toBeVisible();
  await expect(
    page.getByText("Detalhe fictício da ventoinha", { exact: true }),
  ).toBeVisible();
  await capture(page, info.project.name, "ordem");
  await checkZoomReflow(page);
  for (const [label, file] of [
    ["Checklist técnico", "checklist"],
    ["Evidências da OS", "evidencias"],
  ]) {
    await capture(
      page,
      info.project.name,
      file,
      page.getByRole("region", { name: label }),
    );
  }

  const publicPage = await browser.newPage({
    baseURL: new URL(page.url()).origin,
    viewport: page.viewportSize()!,
    isMobile: info.project.use.isMobile,
    hasTouch: info.project.use.hasTouch,
  });
  try {
    const response = await publicPage.goto(showcase).catch(() => null);
    expect(response?.ok(), "Portal da OS sem sessão").toBe(true);
    expect(response?.headers()["cache-control"]).toContain("no-store");
    expect(response?.headers()["referrer-policy"]).toBe("no-referrer");
    expect(response?.headers()["x-robots-tag"]).toContain("noindex");
    await expect(
      publicPage.getByRole("heading", { name: "Acompanhe sua OS" }),
    ).toBeVisible();
    await publicPage.getByRole("link", { name: "Ver orçamento" }).click();
    await expect(
      publicPage.getByRole("heading", { name: "Orçamento" }),
    ).toBeFocused();
    await expect(
      publicPage.getByRole("button", { name: "Aprovar versão 1" }),
    ).toBeVisible();
    const timeline = publicPage.getByRole("region", {
      name: "Histórico de atualizações",
    });
    await expect(timeline).toContainText("Orçamento disponível para consulta.");
    await expect(publicPage.getByText("Análise de bancada")).toHaveCount(0);
    const image = publicPage.getByRole("img", {
      name: "Registro fictício de bancada",
    });
    await expect(image).toBeVisible();
    await expect
      .poll(() =>
        image.evaluate((node) => (node as HTMLImageElement).naturalWidth),
      )
      .toBeGreaterThan(0);
    await expect(
      publicPage.getByText("Detalhe fictício da ventoinha"),
    ).toHaveCount(0);
    await capture(publicPage, info.project.name, "portal");
    await checkZoomReflow(publicPage);
  } finally {
    await publicPage.close();
  }
  expect(externalRequests).toEqual([]);
});
