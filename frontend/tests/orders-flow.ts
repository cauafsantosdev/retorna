import { expect, type Page } from "@playwright/test";

export async function exerciseOrders(page: Page, device: string) {
  const flow = `Recepção de bancada ${device}`;
  await page.goto("/configuracoes/fluxos");
  await page.getByRole("button", { name: "Criar fluxo" }).click();
  await page.getByLabel("Nome do fluxo").fill(flow);
  await page.getByLabel("Etapa 1", { exact: true }).fill("Finalizado");
  await page.getByRole("button", { name: "Adicionar etapa" }).click();
  await page.getByLabel("Etapa 2", { exact: true }).fill("Recepção");
  if (device === "desktop") {
    const source = page.getByRole("button", { name: "Arrastar etapa 1" });
    const target = page.getByRole("button", { name: "Arrastar etapa 2" });
    await source.scrollIntoViewIfNeeded();
    const start = await source.boundingBox(),
      end = await target.boundingBox();
    if (!start || !end) throw new Error("Etapas indisponíveis.");
    const x = start.x + start.width / 2,
      y = start.y + start.height / 2;
    await page.mouse.move(x, y);
    await page.mouse.down();
    await page.mouse.move(x, y + 10, { steps: 3 });
    await expect(source).toHaveAttribute("aria-pressed", "true");
    await page.mouse.move(end.x + end.width / 2, end.y + end.height / 2, {
      steps: 14,
    });
    await expect(
      page.getByText("Posição 2 de 2.", { exact: true }),
    ).toBeAttached();
    await page.mouse.up();
  } else {
    await page.getByRole("button", { name: "Subir etapa 2" }).click();
  }
  await expect(page.getByLabel("Etapa 1", { exact: true })).toHaveValue(
    "Recepção",
  );
  await page.getByRole("button", { name: "Salvar fluxo" }).click();
  await expect(page.getByRole("heading", { name: flow })).toBeVisible();
  await page.goto("/orcamentos");
  await page.getByRole("link", { name: "Novo orçamento" }).click();
  const select = page.getByLabel("Cliente e equipamento");
  const equipment = await select
    .getByRole("option", { name: /DEMO-TEC-01/ })
    .getAttribute("value");
  await select.selectOption(equipment!);
  await page
    .getByLabel("Item do catálogo")
    .selectOption({ label: "Diagnóstico de notebook · Serviço" });
  await page.getByLabel("Quantidade").fill("2,5");
  await page.getByRole("button", { name: "Salvar rascunho" }).click();
  await expect(page.getByText(/Total R\$\s*237,50/)).toBeVisible();
  page.once("dialog", (dialog) => dialog.accept());
  await page.getByRole("button", { name: "Registrar envio" }).click();
  await expect(
    page.getByRole("button", { name: "Registrar aprovação" }),
  ).toBeVisible();
  await page.getByRole("link", { name: "Abrir OS com este orçamento" }).click();
  await page.getByLabel("Modelo de fluxo").selectOption({ label: flow });
  await page
    .getByRole("combobox", { name: "Serviço", exact: true })
    .selectOption({ label: "Diagnóstico de notebook" });
  await page.getByRole("button", { name: "Abrir ordem de serviço" }).click();
  await expect(page.getByRole("heading", { name: /Ordem OS-/ })).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Iniciar execução" }),
  ).toBeDisabled();
  await page.getByLabel("Etapa de destino").selectOption("1");
  await page.getByLabel("Registro interno").fill("Bancada conferida.");
  await page
    .getByRole("button", { name: "Registrar mudança de etapa" })
    .click();
  await expect(page.getByText("Recepção → Finalizado")).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Finalizar OS" }),
  ).toBeDisabled();
  await page
    .getByLabel("Diagnóstico", { exact: true })
    .fill("Inspeção concluída.");
  await page
    .getByRole("button", { name: "Salvar dados do atendimento" })
    .click();
  await expect(page.getByText("Dados técnicos atualizados")).toBeVisible();
  await page.getByRole("link", { name: "Consultar orçamento" }).click();
  page.once("dialog", (dialog) => dialog.accept());
  await page.getByRole("button", { name: "Registrar aprovação" }).click();
  await expect(page.getByText(/Decisão manual registrada/)).toBeVisible();
  await page.getByRole("link", { name: "Ver OS vinculada" }).click();
  await page.getByRole("button", { name: "Iniciar execução" }).click();
  await expect(
    page.getByText("Execução iniciada", { exact: true }),
  ).toBeVisible();
  page.once("dialog", (dialog) => dialog.accept());
  await page.getByRole("button", { name: "Finalizar OS" }).click();
  await expect(page.getByText("Finalização", { exact: true })).toBeVisible();
  await page.reload();
  await expect(page.getByLabel("Diagnóstico", { exact: true })).toHaveValue(
    "Inspeção concluída.",
  );
  await expect(page.getByLabel("Diagnóstico", { exact: true })).toBeDisabled();
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth),
  ).toBeLessThanOrEqual(page.viewportSize()!.width);
}
