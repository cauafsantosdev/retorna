import {
  expect,
  type APIResponse,
  type Browser,
  type Page,
} from "@playwright/test";
import { photo } from "./checklists-flow";

async function json<T>(response: APIResponse, status = 200): Promise<T> {
  expect(response.status()).toBe(status);
  return response.json();
}

function privateHeaders(headers: Record<string, string>) {
  expect(headers["cache-control"]).toContain("no-store");
  expect(headers["referrer-policy"]).toBe("no-referrer");
  expect(headers["x-robots-tag"]).toContain("noindex");
}

async function openPortal(page: Page, url: string, status: number) {
  const response = await page.goto(url).catch(() => null);
  expect(response?.status()).toBe(status);
  privateHeaders(response!.headers());
}

export async function exercisePortal(
  admin: Page,
  technician: Page,
  browser: Browser,
  mobile: boolean,
) {
  const origin = new URL(admin.url()).origin;
  const session = await json<{ csrf_token: string }>(
    await admin.request.get("/api/v1/auth/session"),
  );
  const headers = { Origin: origin, "X-CSRF-Token": session.csrf_token };
  const device = mobile ? "celular" : "desktop";
  const flowName = `Fluxo do portal ${device}`;
  await admin.goto("/configuracoes/fluxos");
  await admin.getByRole("button", { name: "Criar fluxo" }).click();
  await admin.getByLabel("Nome do fluxo").fill(flowName);
  const stages = [
    "Recebido no balcão",
    "Em conferência",
    "Etapa sigilosa de ensaio",
  ];
  for (const [index, name] of stages.entries()) {
    if (index > 0)
      await admin.getByRole("button", { name: "Adicionar etapa" }).click();
    await admin.getByLabel(`Etapa ${index + 1}`, { exact: true }).fill(name);
    await admin
      .getByRole("checkbox", { name: "Visível ao cliente" })
      .nth(index)
      .setChecked(index < 2);
  }
  await admin.getByRole("button", { name: "Salvar fluxo" }).click();
  await expect(admin.getByRole("heading", { name: flowName })).toBeVisible();

  const customerName = `Cliente fictício do portal ${device}`;
  await admin.goto("/clientes/novo");
  await admin.getByLabel("Nome", { exact: true }).fill(customerName);
  await admin.getByRole("button", { name: "Salvar cadastro" }).click();
  await expect(
    admin.getByRole("heading", { name: customerName }),
  ).toBeVisible();
  const customerPath = new URL(admin.url()).pathname;
  const customerId = customerPath.split("/").at(-1);
  await admin.getByRole("link", { name: "Novo equipamento" }).click();
  await admin.getByLabel("Categoria", { exact: true }).fill("Notebook");
  await admin.getByLabel("Marca", { exact: true }).fill("Circuito Sul");
  await admin.getByLabel("Modelo", { exact: true }).fill(`Portal ${device}`);
  await admin.getByRole("button", { name: "Salvar cadastro" }).click();
  await expect(
    admin.getByRole("heading", { name: `Circuito Sul Portal ${device}` }),
  ).toBeVisible();
  const equipmentPath = new URL(admin.url()).pathname;
  const equipmentId = equipmentPath.split("/").at(-1)!;

  await admin.goto("/orcamentos/novo");
  await admin.getByLabel("Cliente e equipamento").selectOption(equipmentId);
  await admin
    .getByLabel("Item do catálogo")
    .selectOption({ label: "Diagnóstico de notebook · Serviço" });
  await admin.getByLabel("Descrição do item").fill("Diagnóstico de ensaio");
  await admin.getByRole("button", { name: "Salvar rascunho" }).click();
  const openOrder = admin.getByRole("link", {
    name: "Abrir OS com este orçamento",
  });
  await expect(openOrder).toBeVisible();
  const quote = { id: new URL(admin.url()).pathname.split("/").at(-1)! };
  await openOrder.click();
  const [workflowId] = await admin
    .getByLabel("Modelo de fluxo")
    .selectOption({ label: flowName });
  const [serviceId] = await admin
    .getByLabel("Serviço", { exact: true })
    .selectOption({ label: "Diagnóstico de notebook" });
  await admin
    .getByLabel("Modelo de checklist")
    .selectOption({ label: "Verificações de bancada" });
  await admin.getByRole("button", { name: "Abrir ordem de serviço" }).click();
  await expect(admin.getByRole("heading", { name: /Ordem OS-/ })).toBeVisible();
  const orderPage = new URL(admin.url()).pathname;
  const order = await json<{ id: string; number: number }>(
    await admin.request.get(
      "/api/v1" + orderPage.replace("/ordens", "/orders"),
    ),
  );
  const notes = admin.getByRole("form", { name: "Dados do atendimento" });
  await notes
    .getByLabel("Diagnóstico", { exact: true })
    .fill("Diagnóstico interno de ensaio");
  await notes.getByLabel("Observação interna").fill("Nota interna de ensaio");
  await notes
    .getByLabel("Motivo de espera", { exact: true })
    .fill("Motivo de espera interno");
  await notes.getByLabel("Observação pública").fill("Aviso de atendimento");
  await notes
    .getByLabel("Instruções públicas de retirada ou entrega")
    .fill("Retire no balcão principal.");
  await notes
    .getByRole("button", { name: "Salvar dados do atendimento" })
    .click();
  await expect(admin.getByText("Dados técnicos atualizados")).toBeVisible();

  const linkApi = `/api/v1/orders/${order.id}/portal-link`;

  const viewer = await browser.newContext({
    viewport: admin.viewportSize()!,
    isMobile: mobile,
    hasTouch: mobile,
  });
  try {
    const customer = await viewer.newPage();
    let externalRequests = 0;
    viewer.on("request", (request) => {
      if (new URL(request.url()).origin !== origin) externalRequests++;
    });
    await admin.goto(orderPage);
    const tracking = admin.getByRole("region", {
      name: "Acompanhamento do cliente",
    });
    const linkField = tracking.getByRole("textbox", {
      name: "Link de acompanhamento",
      exact: true,
    });
    await tracking.getByRole("button", { name: "Gerar link" }).click();
    await expect(
      tracking.getByText("Link de acompanhamento gerado."),
    ).toBeVisible();
    const link = await linkField.inputValue();
    expect(Boolean(link.match(/\/acompanhar\/[A-Za-z0-9_-]{43}$/))).toBe(true);
    const qr = tracking.getByRole("img", { name: /QR Code/ });
    await expect
      .poll(() =>
        qr.evaluate((node: HTMLCanvasElement) => {
          const pixels = node
            .getContext("2d")!
            .getImageData(0, 0, node.width, node.height).data;
          return pixels.some(
            (pixel, index) =>
              index % 4 === 3 && pixel === 255 && pixels[index - 1] === 0,
          );
        }),
      )
      .toBe(true);
    await tracking.getByRole("button", { name: "Copiar link" }).click();
    await expect(
      tracking.getByText(/Link copiado|Copie o link selecionado/),
    ).toBeVisible();
    await admin.reload();
    await expect(linkField).toHaveCount(0);

    await openPortal(customer, link, 200);
    await expect(
      customer.getByRole("heading", { name: "Acompanhe sua OS" }),
    ).toBeVisible();
    await expect(
      customer.getByText(`OS-${order.number} · Diagnóstico de notebook`),
    ).toBeVisible();
    await expect(
      customer.getByText("Nenhum orçamento disponível para consulta."),
    ).toBeVisible();
    await expect(
      customer.getByRole("navigation", { name: "Navegação principal" }),
    ).toHaveCount(0);
    expect((await viewer.cookies()).length).toBe(0);
    expect(
      await customer.evaluate(() => document.documentElement.scrollWidth),
    ).toBeLessThanOrEqual(admin.viewportSize()!.width);
    await expect(
      customer.getByText("Retire no balcão principal."),
    ).toBeVisible();
    await expect(
      customer.getByText(
        /Diagnóstico interno|Nota interna|Motivo de espera interno/,
      ),
    ).toHaveCount(0);

    await technician.goto(orderPage);
    await expect(
      technician.getByRole("heading", { name: "Acompanhamento do cliente" }),
    ).toHaveCount(0);
    expect((await technician.request.get(linkApi)).status()).toBe(403);
    await expect(
      technician.getByRole("button", { name: "Iniciar execução" }),
    ).toBeDisabled();

    await admin.goto(`/orcamentos/${quote.id}`);
    const shareQuote = async () => {
      admin.once("dialog", (dialog) => dialog.accept());
      await admin.getByRole("button", { name: "Registrar envio" }).click();
      await expect(
        admin.getByRole("button", { name: "Registrar aprovação", exact: true }),
      ).toBeVisible();
    };
    const refresh = () =>
      customer
        .getByRole("button", { name: "Atualizar acompanhamento" })
        .click();
    await shareQuote();
    await refresh();
    await expect(customer.getByText("Diagnóstico de ensaio")).toBeVisible();
    const reject = customer.getByRole("button", { name: "Rejeitar versão 1" });
    customer.once("dialog", (dialog) => dialog.dismiss());
    await reject.click();
    await expect(reject).toBeEnabled();
    customer.once("dialog", (dialog) => dialog.accept());
    await reject.click();
    await expect(
      customer.getByText("Rejeitado", { exact: true }),
    ).toBeVisible();
    await admin
      .getByRole("button", { name: "Atualizar situação do orçamento" })
      .click();
    await expect(
      admin.getByText(/Decisão registrada pelo portal em/),
    ).toBeVisible();
    await expect(admin.getByText("Rejeitado · Versão 1")).toBeVisible();
    await technician
      .getByRole("button", { name: "Atualizar situação do orçamento" })
      .click();
    await expect(
      technician.getByText("Orçamento rejeitado", { exact: true }),
    ).toBeVisible();
    await expect(
      technician.getByRole("button", { name: "Iniciar execução" }),
    ).toBeDisabled();

    admin.once("dialog", (dialog) => dialog.accept());
    await admin.getByRole("button", { name: "Criar revisão" }).click();
    await expect(admin.getByText("Rascunho · Versão 2")).toBeVisible();
    await shareQuote();
    await refresh();
    customer.once("dialog", (dialog) => dialog.accept());
    await customer.getByRole("button", { name: "Aprovar versão 2" }).click();
    await expect(customer.getByText("Aprovado", { exact: true })).toBeVisible();

    await technician
      .getByRole("button", { name: "Atualizar situação do orçamento" })
      .click();
    const begin = technician.getByRole("button", { name: "Iniciar execução" });
    await expect(begin).toBeEnabled();
    await begin.click();
    await expect(technician.getByText(/Execução iniciada em/)).toBeVisible();
    const finish = technician.getByRole("button", { name: "Finalizar OS" });
    await expect(finish).toBeDisabled();
    const checklist = technician.getByRole("region", {
      name: "Checklist técnico",
    });
    for (const item of await checklist.getByRole("listitem").all()) {
      if (await item.getByText("Obrigatório", { exact: true }).isVisible()) {
        await item.getByRole("checkbox").check();
        await item.getByRole("button", { name: /Salvar/ }).click();
      }
    }
    await expect(finish).toBeEnabled();
    const record = technician.getByRole("region", { name: "Evidências da OS" });
    const file = await photo(technician);
    for (const caption of [
      "Foto pública de ensaio",
      "Foto privada de ensaio",
    ]) {
      await record.getByLabel("Arquivo da evidência").setInputFiles(file);
      await record.getByLabel("Legenda (opcional)").fill(caption);
      await record.getByRole("button", { name: "Enviar evidência" }).click();
      await expect(record.getByText(caption, { exact: true })).toBeVisible();
    }
    await technician.getByLabel("Etapa de destino").selectOption("1");
    await technician
      .getByLabel("Permitir exibição desta mudança ao cliente")
      .check();
    await technician
      .getByLabel("Registro público")
      .fill("Conferência registrada pela equipe.");
    await technician
      .getByLabel("Registro interno")
      .fill("Medidas internas de ensaio");
    await technician
      .getByRole("button", { name: "Registrar mudança de etapa" })
      .click();
    await admin.goto(orderPage);
    const card = admin
      .getByRole("listitem")
      .filter({ hasText: "Foto pública de ensaio" });
    admin.once("dialog", (dialog) => dialog.accept());
    await card
      .getByRole("button", { name: "Autorizar compartilhamento" })
      .click();
    await expect(card.getByText("Compartilhamento autorizado")).toBeVisible();

    const imageRequest = customer.waitForRequest(
      (request) =>
        request.resourceType() === "image" &&
        request.url().includes("/evidencias/"),
    );
    await refresh();
    await expect(
      customer.getByText("Conferência registrada pela equipe."),
    ).toBeVisible();
    await expect(
      customer.getByText(/Medidas internas de ensaio|Foto privada de ensaio/),
    ).toHaveCount(0);
    const image = customer.getByRole("img", { name: "Foto pública de ensaio" });
    await image.scrollIntoViewIfNeeded();
    await expect
      .poll(() => image.evaluate((node: HTMLImageElement) => node.naturalWidth))
      .toBeGreaterThan(0);
    const resource = await imageRequest;
    expect((await resource.allHeaders())["referer"]).toBeUndefined();
    expect(externalRequests).toBe(0);
    const imagePath = new URL(resource.url()).pathname;

    const other = await json<{ id: string }>(
      await admin.request.post("/api/v1/orders", {
        headers,
        data: {
          customer_id: customerId,
          equipment_id: equipmentId,
          service_id: serviceId,
          workflow_id: workflowId,
          without_quote: true,
        },
      }),
      201,
    );
    const otherLink = await json<{ url: string }>(
      await admin.request.post(`/api/v1/orders/${other.id}/portal-link`, {
        headers,
        data: {},
      }),
      201,
    );
    const reference = imagePath.split("/").at(-2);
    const wrongOrder = await viewer.request.get(
      `${otherLink.url}/evidencias/${reference}/content`,
    );
    expect(wrongOrder.status()).toBe(404);
    privateHeaders(wrongOrder.headers());
    const privateCard = admin
      .getByRole("listitem")
      .filter({ hasText: "Foto privada de ensaio" });
    const privatePath = await privateCard
      .getByRole("link", { name: /Abrir imagem/ })
      .getAttribute("href");
    expect((await viewer.request.get(origin + privatePath)).status()).toBe(401);

    admin.once("dialog", (dialog) => dialog.accept());
    await tracking.getByRole("button", { name: "Rotacionar link" }).click();
    await expect(
      tracking.getByText("Link de acompanhamento gerado."),
    ).toBeVisible();
    const replacement = await linkField.inputValue();
    expect(replacement !== link).toBe(true);
    await openPortal(customer, link, 404);
    expect((await viewer.request.get(origin + imagePath)).status()).toBe(404);
    await openPortal(customer, replacement, 200);
    await expect(customer.getByText("Aprovado", { exact: true })).toBeVisible();
    admin.once("dialog", (dialog) => dialog.accept());
    await tracking.getByRole("button", { name: "Revogar link" }).click();
    await expect(
      tracking.getByText("Link de acompanhamento revogado."),
    ).toBeVisible();
    await openPortal(customer, replacement, 404);
    await expect(
      customer.getByRole("heading", {
        name: "Link de acompanhamento indisponível",
      }),
    ).toBeVisible();
    await openPortal(
      customer,
      origin + "/acompanhar/link-de-ensaio-invalido",
      404,
    );
  } finally {
    await viewer.close();
  }
  return { ...order, workflowId, customerPath, equipmentPath };
}
