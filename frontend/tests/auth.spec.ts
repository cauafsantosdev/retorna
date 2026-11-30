import { randomBytes } from "node:crypto";
import { expect, test, type Page } from "@playwright/test";
import { exerciseChecklists } from "./checklists-flow";
import { exercisePortal } from "./portal-flow";
import { exerciseRecurrence } from "./recurrence-flow";
import { capture } from "./visual";

async function signIn(page: Page, email: string, password: string) {
  await page.getByLabel("E-mail", { exact: true }).fill(email);
  await page.getByLabel("Senha", { exact: true }).fill(password);
  await page.getByRole("button", { name: "Entrar", exact: true }).click();
  await expect(
    page.getByRole("heading", { name: "Área de trabalho" }),
  ).toBeVisible();
  await expect(page).toHaveURL(/\/dashboard$/);
}

async function navigate(page: Page, label: string) {
  const menu = page.getByRole("button", { name: "Abrir menu" });
  if (await menu.isVisible()) {
    await menu.click();
    await expect(
      page.getByRole("dialog", { name: "Menu da empresa" }),
    ).toBeVisible();
  }
  await page.getByRole("link", { name: label, exact: true }).click();
}

test("sign in, reload, administer accounts and end a real session", async ({
  page,
  browser,
}, info) => {
  const adminPassword = process.env.E2E_PASSWORD;
  if (!adminPassword)
    throw new Error("O ambiente E2E precisa provisionar a senha.");
  const label = `Operação ${info.project.name}`;
  const email = `${info.project.name}@equipe.example.com`;
  const staffPassword = randomBytes(24).toString("base64url");
  test.setTimeout(120_000);

  await page.goto("/configuracoes/usuarios");
  await expect(page).toHaveURL(/\/login$/);
  await signIn(page, "admin@oficina-horizonte.example.com", adminPassword);
  await page.reload();
  await expect(page.getByText("Olá, Administração Horizonte")).toBeVisible();
  await expect(
    page.getByText("Faturamento gerencial", { exact: true }),
  ).toBeVisible();
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth),
  ).toBeLessThanOrEqual(page.viewportSize()!.width);
  expect(
    await page.evaluate(() => document.cookie.includes("retorna_session")),
  ).toBe(false);

  await navigate(page, "Modelos de fluxo");
  const editWorkflow = page.getByRole("button", {
    name: "Editar Oficina mecânica",
  });
  await editWorkflow.focus();
  await page.keyboard.press("Enter");
  await expect(page.getByLabel("Nome do fluxo")).toBeFocused();
  await capture(page, info.project.name, "fluxo");
  const moveDown = page.getByRole("button", { name: "Descer etapa 1" });
  const firstStep = page.getByLabel("Etapa 1", { exact: true });
  const secondStep = await page
    .getByLabel("Etapa 2", { exact: true })
    .inputValue();
  await moveDown.focus();
  await page.keyboard.press("Enter");
  await expect(firstStep).toHaveValue(secondStep);
  await page.getByRole("button", { name: "Cancelar edição" }).click();
  await expect(editWorkflow).toBeFocused();

  await navigate(page, "Empresa");
  await expect(page.getByRole("heading", { name: "Empresa" })).toBeVisible();
  await expect(page.getByLabel("Nome da empresa", { exact: true })).toHaveValue(
    "Oficina Horizonte",
  );
  await page
    .getByLabel("E-mail de contato (opcional)")
    .fill("contato@oficina-horizonte.example.com");
  await page.getByRole("button", { name: "Salvar dados da empresa" }).click();
  await expect(page.getByRole("status")).toHaveText("Dados da empresa salvos.");
  await page.reload();
  await expect(page.getByLabel("E-mail de contato (opcional)")).toHaveValue(
    "contato@oficina-horizonte.example.com",
  );

  await navigate(page, "Usuários");
  await page.getByRole("button", { name: "Novo usuário" }).click();
  await page.getByLabel("Nome", { exact: true }).fill(label);
  await page.getByLabel("E-mail", { exact: true }).fill(email);
  await page.getByLabel("Perfil", { exact: true }).selectOption("technician");
  await page.getByLabel("Senha inicial").fill(staffPassword);
  await page.getByRole("button", { name: "Salvar usuário" }).click();
  await expect(
    page.getByRole("status").filter({ hasText: "Usuário cadastrado." }),
  ).toBeVisible();
  const row = page.getByRole("listitem").filter({ hasText: email });
  await expect(row).toContainText("Técnico · Ativo");
  const width = await page.evaluate(() => document.documentElement.scrollWidth);
  expect(width).toBeLessThanOrEqual(page.viewportSize()!.width);

  const staff = await browser.newPage({
    baseURL: new URL(page.url()).origin,
    viewport: page.viewportSize() ?? undefined,
    isMobile:
      info.project.name.startsWith("mobile") || info.project.name === "tablet",
    hasTouch:
      info.project.name.startsWith("mobile") || info.project.name === "tablet",
  });
  try {
    await staff.goto("/login");
    await signIn(staff, email, staffPassword);
    await expect(
      staff.getByText("Faturamento gerencial", { exact: true }),
    ).toHaveCount(0);
    await expect(
      staff.getByRole("link", { name: "Usuários", exact: true }),
    ).toHaveCount(0);
    await staff.goto("/configuracoes/usuarios");
    await expect(
      staff.getByRole("heading", { name: "Acesso restrito" }),
    ).toBeVisible();
    expect((await staff.request.get("/api/v1/users")).status()).toBe(403);

    await staff.goto("/orcamentos");
    await expect(
      staff.getByRole("heading", { name: "Acesso restrito" }),
    ).toBeVisible();
    await staff.goto("/ordens?status=open");
    await expect(staff.getByRole("link", { name: "Nova OS" })).toHaveCount(0);
    await staff.getByRole("link", { name: /OS-.*Revisão preventiva/ }).click();
    await expect(
      staff.getByRole("heading", { name: "Histórico da OS" }),
    ).toBeVisible();
    await expect(
      staff.getByRole("button", { name: "Iniciar execução" }),
    ).toBeEnabled();
    expect(
      await staff.evaluate(() => document.documentElement.scrollWidth),
    ).toBeLessThanOrEqual(staff.viewportSize()!.width);

    await test.step("Preencher checklist e validar a galeria da OS", () =>
      exerciseChecklists(page, staff, info.project.name));
    if (["desktop", "mobile"].includes(info.project.name)) {
      const order =
        await test.step("Acompanhar a OS e decidir pelo portal em outro contexto", () =>
          exercisePortal(page, staff, browser, info.project.name === "mobile"));
      await test.step("Finalizar, converter retorno e persistir simulações", () =>
        exerciseRecurrence(page, staff, order, info.project.name === "mobile"));
    }
    await page.goto("/configuracoes/usuarios");
    await row.getByRole("button", { name: `Editar ${label}` }).click();
    await page.getByLabel("Situação").selectOption("inactive");
    page.once("dialog", (dialog) => dialog.accept());
    await page.getByRole("button", { name: "Salvar usuário" }).click();
    await expect(row).toContainText("Desativado");
    await staff.reload();
    await expect(staff).toHaveURL(/\/login$/);
  } finally {
    await staff.close();
  }

  await page.getByRole("button", { name: "Sair", exact: true }).click();
  await expect(page).toHaveURL(/\/login$/);
  await page.goto("/dashboard");
  await expect(page).toHaveURL(/\/login$/);
});
