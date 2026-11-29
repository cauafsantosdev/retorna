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
  const equipment = (
    await json<{ items: { id: string; customer: { id: string } }[] }>(
      await admin.request.get("/api/v1/equipment?q=DEMO-TEC-01"),
    )
  ).items[0];
  const service = (
    await json<{ items: { id: string }[] }>(
      await admin.request.get(
        "/api/v1/catalog?q=Diagn%C3%B3stico%20de%20notebook",
      ),
    )
  ).items[0];
  const flow = await json<{ id: string }>(
    await admin.request.post("/api/v1/workflows", {
      headers,
      data: {
        name: "Fluxo do portal " + (mobile ? "celular" : "desktop"),
        steps: [
          { name: "Recebido no balcão", color: "#08645a", public: true },
          { name: "Em conferência", color: "#08645a", public: true },
          { name: "Etapa sigilosa de ensaio", color: "#08645a", public: false },
        ],
      },
    }),
    201,
  );
  const checklist = (
    await json<{ id: string; name: string }[]>(
      await admin.request.get(
        `/api/v1/checklist-templates?service_id=${service.id}`,
      ),
    )
  ).find(({ name }) => name === "Verificações de bancada");
  if (!checklist)
    throw new Error("O seed deve incluir o checklist de bancada.");
  const equipmentLink = {
    customer_id: equipment.customer.id,
    equipment_id: equipment.id,
  };
  const quote = await json<{ id: string }>(
    await admin.request.post("/api/v1/quotes", {
      headers,
      data: {
        ...equipmentLink,
        items: [
          {
            catalog_id: service.id,
            quantity: "1",
            description: "Diagnóstico de ensaio",
          },
        ],
      },
    }),
    201,
  );
  const createOrder = (quoteId?: string) =>
    admin.request.post("/api/v1/orders", {
      headers,
      data: {
        ...equipmentLink,
        service_id: service.id,
        workflow_id: flow.id,
        quote_id: quoteId ?? null,
        without_quote: !quoteId,
        checklist_template_id: quoteId ? checklist.id : null,
        diagnosis: "Diagnóstico interno de ensaio",
        internal_note: "Nota interna de ensaio",
        wait_reason: "Motivo de espera interno",
        public_note: "Aviso de atendimento",
        instructions: "Retire no balcão principal.",
      },
    });
  const order = await json<{ id: string; number: number }>(
    await createOrder(quote.id),
    201,
  );
  const orderPage = `/ordens/${order.id}`;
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

    const other = await json<{ id: string }>(await createOrder(), 201);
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
  return { ...order, workflowId: flow.id };
}
