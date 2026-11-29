import { exerciseOrders } from "./orders-flow";
import { expect, test, type Page } from "@playwright/test";

async function navigate(page: Page, label: string) {
  const menu = page.getByRole("button", { name: "Abrir menu" });
  if (await menu.isVisible()) await menu.click();
  await page
    .getByRole("navigation", { name: "Navegação principal" })
    .getByRole("link", { name: label, exact: true })
    .click();
}

async function save(page: Page) {
  await page.getByRole("button", { name: "Salvar cadastro" }).click();
  await expect(
    page.getByRole("status").filter({ hasText: "Cadastro salvo." }),
  ).toBeVisible();
}

async function archive(page: Page) {
  page.once("dialog", (dialog) => dialog.accept());
  await page.getByRole("button", { name: "Arquivar", exact: true }).click();
  await expect(
    page.getByRole("button", { name: "Reativar", exact: true }),
  ).toBeVisible();
}

async function filter(page: Page, query: string, status = "active") {
  await page.getByRole("searchbox", { name: "Buscar" }).fill(query);
  await page.getByLabel("Situação").selectOption(status);
  await page.getByRole("button", { name: "Aplicar filtros" }).click();
}

test("register equipment and catalog, then process a quote and work order", async ({
  page,
}, info) => {
  test.skip(
    info.project.name !== "desktop" && info.project.name !== "mobile",
    "Fluxo completo em desktop e 390 px.",
  );
  test.setTimeout(120_000);
  const password = process.env.E2E_PASSWORD;
  if (!password) throw new Error("Senha temporária indisponível.");
  const suffix = info.project.name;
  const customer = `Cliente Sintético ${suffix}`;
  const equipment = `Via Clara Bancada ${suffix}`;
  const item = `Calibração Sintética ${suffix}`;

  await page.goto("/login");
  await page
    .getByLabel("E-mail", { exact: true })
    .fill("admin@oficina-horizonte.example.com");
  await page.getByLabel("Senha", { exact: true }).fill(password);
  await page.getByRole("button", { name: "Entrar", exact: true }).click();
  await expect(page).toHaveURL(/\/dashboard$/);

  await navigate(page, "Clientes");
  if (suffix === "desktop") await expect(page.getByRole("table")).toBeVisible();
  else await expect(page.getByRole("list", { name: "Clientes" })).toBeVisible();
  const width = await page.evaluate(() => document.documentElement.scrollWidth);
  expect(width).toBeLessThanOrEqual(page.viewportSize()!.width);

  await page.getByRole("link", { name: "Novo cliente" }).click();
  await page.getByRole("button", { name: "Salvar cadastro" }).click();
  await expect(page.getByText("Preencha este campo.")).toBeVisible();
  await page.getByLabel("Nome", { exact: true }).fill(customer);
  await page
    .getByLabel("E-mail (opcional)")
    .fill(`${suffix}@cliente.example.com`);
  await save(page);
  await expect(page.getByRole("heading", { name: customer })).toBeVisible();
  const customerPath = new URL(page.url()).pathname;
  await page.getByRole("link", { name: "Editar", exact: true }).click();
  await page
    .getByLabel("Observações internas (opcional)")
    .fill("Contato de teste");
  await save(page);
  await page.reload();
  await expect(page.getByText("Contato de teste")).toBeVisible();
  await expect(
    page.getByText("Nenhuma ordem de serviço vinculada."),
  ).toBeVisible();

  await navigate(page, "Equipamentos");
  await page.getByRole("link", { name: "Novo equipamento" }).click();
  await page.getByRole("searchbox", { name: "Buscar cliente" }).fill(customer);
  await page.getByRole("button", { name: "Buscar", exact: true }).click();
  await page.getByRole("link", { name: customer, exact: true }).click();
  await page.getByLabel("Categoria", { exact: true }).fill("Notebook");
  await page.getByLabel("Marca", { exact: true }).fill("Via Clara");
  await page.getByLabel("Modelo", { exact: true }).fill(`Bancada ${suffix}`);
  await save(page);
  await expect(page.getByRole("heading", { name: equipment })).toBeVisible();
  await expect(
    page.getByRole("link", { name: customer, exact: true }),
  ).toHaveAttribute("href", customerPath);
  await page.getByRole("link", { name: "Editar", exact: true }).click();
  await page.getByLabel("Identificador (opcional)").fill(`SINT-${suffix}`);
  await save(page);
  await expect(page.getByText(`SINT-${suffix}`)).toBeVisible();
  await archive(page);

  await page.goto(customerPath);
  await page.getByRole("link", { name: "Ver equipamentos" }).click();
  await expect(
    page.getByRole("link", { name: equipment, exact: true }),
  ).toBeVisible();
  await page.goto(customerPath);
  await archive(page);
  await navigate(page, "Clientes");
  await filter(page, customer, "archived");
  await expect(
    page.getByRole("link", { name: customer, exact: true }),
  ).toBeVisible();

  await navigate(page, "Catálogo");
  await page.getByRole("link", { name: "Novo item" }).click();
  await page.getByLabel("Nome", { exact: true }).fill(item);
  await page.getByLabel("Preço unitário (R$)").fill("1,005");
  await save(page);
  await expect(page.getByText(/R\$\s*1,01/)).toBeVisible();
  await page.getByRole("link", { name: "Editar", exact: true }).click();
  await page.getByLabel("Tipo", { exact: true }).selectOption("material");
  await page.getByLabel("Preço unitário (R$)").fill("85,50");
  await save(page);
  await expect(page.getByText(/R\$\s*85,50/)).toBeVisible();
  await archive(page);
  await navigate(page, "Catálogo");
  await page.getByLabel("Tipo").selectOption("material");
  await filter(page, item, "archived");
  await expect(
    page.getByRole("link", { name: item, exact: true }),
  ).toBeVisible();
  await test.step("Orçamento, fluxo e ordem de serviço", () =>
    exerciseOrders(page, suffix));
});
