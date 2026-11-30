import { expect, type Page } from "@playwright/test";

export async function photo(page: Page) {
  const encoded = await page.evaluate(() => {
    const canvas = document.createElement("canvas");
    canvas.width = 24;
    canvas.height = 16;
    const ctx = canvas.getContext("2d")!;
    ctx.fillStyle = "#08645a";
    ctx.fillRect(0, 0, 24, 16);
    ctx.fillStyle = "#bfe3d6";
    ctx.fillRect(4, 4, 16, 8);
    return canvas.toDataURL("image/png").split(",")[1];
  });
  return {
    name: "bancada-ficticia.png",
    mimeType: "image/png",
    buffer: Buffer.from(encoded, "base64"),
  };
}

export async function exerciseChecklists(
  admin: Page,
  technician: Page,
  device: string,
) {
  const title = `Inspeção sintética ${device}`;
  const required = "Conferir alimentação";
  const optional = "Registrar recomendação";
  await admin.goto("/configuracoes/checklists");
  await admin.getByRole("button", { name: "Novo modelo de checklist" }).click();
  await admin.getByLabel("Nome do modelo").fill(title);
  await admin
    .getByLabel("Serviço associado")
    .selectOption({ label: "Diagnóstico de notebook" });
  await admin.getByLabel("Descrição do item 1").fill(optional);
  await admin.getByRole("button", { name: "Adicionar item" }).click();
  await admin.getByLabel("Descrição do item 2").fill(required);
  await admin
    .getByRole("checkbox", { name: "Obrigatório", exact: true })
    .nth(1)
    .check();
  await admin.getByRole("button", { name: "Subir item 2" }).click();
  await expect(admin.getByLabel("Descrição do item 1")).toHaveValue(required);
  await admin.getByRole("button", { name: "Salvar modelo" }).click();
  await expect(admin.getByRole("heading", { name: title })).toBeVisible();

  await admin.goto("/ordens/nova");
  const selector = admin.getByLabel("Cliente e equipamento");
  const equipment = await selector
    .getByRole("option", { name: /DEMO-TEC-01/ })
    .getAttribute("value");
  await selector.selectOption(equipment!);
  await admin
    .getByLabel("Orçamento")
    .selectOption({ label: "Serviço sem orçamento" });
  await admin
    .getByLabel("Serviço", { exact: true })
    .selectOption({ label: "Diagnóstico de notebook" });
  await admin
    .getByLabel("Modelo de fluxo")
    .selectOption({ label: "Assistência técnica" });
  await admin.getByLabel("Modelo de checklist").selectOption({ label: title });
  await admin.getByRole("button", { name: "Abrir ordem de serviço" }).click();
  await expect(admin).toHaveURL(/\/ordens\/[a-f0-9-]+$/);
  const order = admin.url();
  await expect(admin.getByRole("heading", { name: title })).toBeVisible();

  await admin.goto("/configuracoes/checklists");
  const model = admin.getByRole("article").filter({ hasText: title });
  await model.getByRole("button", { name: "Editar modelo" }).click();
  await admin
    .getByLabel("Descrição do item 1")
    .fill("Conferir tensão na fonte");
  await admin.getByRole("button", { name: "Salvar modelo" }).click();
  await expect(model.getByText(/Conferir tensão na fonte/)).toBeVisible();
  await admin.goto(order);

  await technician.goto(order);
  const finalize = technician.getByRole("button", { name: "Finalizar OS" });
  await expect(finalize).toBeDisabled();
  await expect(
    technician.getByText("0 de 2 concluídos · 1 item obrigatório pendente"),
  ).toBeVisible();
  const verification = technician.getByRole("form", { name: required });
  await verification.getByLabel("Verificação concluída").check();
  await verification
    .getByLabel("Observação interna")
    .fill("Medição fictícia dentro do previsto.");
  await verification
    .getByRole("button", { name: "Salvar verificação" })
    .click();
  await expect(
    technician.getByText("1 de 2 concluídos · 0 itens obrigatórios pendentes"),
  ).toBeVisible();
  await expect(verification.getByText(/Concluído por/)).toBeVisible();
  await expect(finalize).toBeEnabled();

  const evidence = technician.getByRole("region", { name: "Evidências da OS" });
  const upload = evidence.getByRole("button", { name: "Enviar evidência" });
  const picker = evidence.getByLabel("Arquivo da evidência");
  const choosing = technician.waitForEvent("filechooser");
  await evidence.getByRole("button", { name: "Selecionar arquivo" }).click();
  await (
    await choosing
  ).setFiles({
    name: "invalido.svg",
    mimeType: "image/svg+xml",
    buffer: Buffer.from("<svg/>"),
  });
  await upload.click();
  await expect(evidence.getByRole("alert")).toContainText("JPEG, PNG ou WebP");
  await expect(picker).toHaveAttribute("aria-invalid", "true");

  const file = await photo(technician);
  if (device === "mobile") {
    await expect(
      evidence.getByRole("button", { name: "Tirar foto" }),
    ).toBeVisible();
    await evidence.locator('input[capture="environment"]').setInputFiles(file);
  } else {
    const firstFile =
      device === "desktop"
        ? {
            ...file,
            buffer: Buffer.concat([
              file.buffer,
              Buffer.alloc(10 * 1024 * 1024 - file.buffer.length),
            ]),
          }
        : file;
    await picker.setInputFiles(firstFile);
  }
  await evidence.getByLabel("Categoria").selectOption("before");
  await evidence
    .getByLabel("Legenda (opcional)")
    .fill("Foto fictícia da bancada");
  await upload.click();
  await expect(evidence.getByText("Evidência enviada.")).toBeVisible();

  const card = evidence
    .getByRole("listitem")
    .filter({ hasText: "Foto fictícia da bancada" });
  await expect(card.getByText("Privada", { exact: true })).toBeVisible();
  await expect(
    card.getByRole("button", { name: "Autorizar compartilhamento" }),
  ).toHaveCount(0);
  const image = card.getByRole("img", { name: "Foto fictícia da bancada" });
  await expect(image).toBeVisible();
  await expect
    .poll(() =>
      image.evaluate((element: HTMLImageElement) => element.naturalWidth),
    )
    .toBeGreaterThan(0);
  const content = await card
    .getByRole("link", { name: "Abrir imagem: Foto fictícia da bancada" })
    .getAttribute("href");
  expect(
    await technician.evaluate(
      async (path) => (await fetch(path!, { credentials: "omit" })).status,
      content,
    ),
  ).toBe(401);

  await picker.setInputFiles(file);
  await evidence
    .getByLabel("Legenda (opcional)")
    .fill("Foto duplicada de ensaio");
  await upload.click();
  const duplicate = evidence
    .getByRole("listitem")
    .filter({ hasText: "Foto duplicada de ensaio" });
  await expect(duplicate).toBeVisible();
  technician.once("dialog", (dialog) => dialog.accept());
  await duplicate.getByRole("button", { name: "Remover imagem" }).click();
  await expect(evidence.getByText("Evidência removida.")).toBeVisible();
  await evidence.getByText("Evidências removidas (1)").click();
  await expect(
    evidence.getByText(/Foto duplicada de ensaio · removida por/),
  ).toBeVisible();

  await admin.reload();
  const adminEvidence = admin.getByRole("region", { name: "Evidências da OS" });
  admin.once("dialog", (dialog) => dialog.accept());
  await adminEvidence
    .getByRole("button", { name: "Autorizar compartilhamento" })
    .click();
  await expect(
    adminEvidence.getByText("Compartilhamento autorizado"),
  ).toBeVisible();
  await adminEvidence.getByRole("button", { name: "Tornar privada" }).click();
  await expect(
    adminEvidence.getByText("Privada", { exact: true }),
  ).toBeVisible();
  await expect(admin.getByText(/O checklist já foi preenchido/)).toBeVisible();

  technician.once("dialog", (dialog) => dialog.accept());
  await finalize.click();
  await expect(
    technician.getByText("Finalização", { exact: true }),
  ).toBeVisible();
  await technician.reload();
  await expect(finalize).toHaveCount(0);
  await expect(
    verification.getByText("Medição fictícia dentro do previsto."),
  ).toBeVisible();
  await expect(image).toBeVisible();
  expect(
    await technician.evaluate(() => document.documentElement.scrollWidth),
  ).toBeLessThanOrEqual(technician.viewportSize()!.width);
}
