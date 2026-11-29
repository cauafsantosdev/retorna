import { expect, type APIResponse, type Page } from "@playwright/test";

async function requireJson<T>(response: APIResponse) {
  expect(response.ok()).toBe(true);
  return (await response.json()) as T;
}

const brl = new Intl.NumberFormat("pt-BR", {
  style: "currency",
  currency: "BRL",
});

const localDate = new Intl.DateTimeFormat("sv-SE", {
  timeZone: "America/Sao_Paulo",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

export async function exerciseRecurrence(
  admin: Page,
  technician: Page,
  order: { id: string; number: number; workflowId: string },
  mobile: boolean,
) {
  const orderPage = `/ordens/${order.id}`;
  const dashboardPath = "/api/v1/dashboard";
  const origin = new URL(admin.url()).origin;
  const { csrf_token: csrf } = await requireJson<{ csrf_token: string }>(
    await admin.request.get("/api/v1/auth/session"),
  );
  const headers = { Origin: origin, "X-CSRF-Token": csrf };
  const revenue = async () =>
    Number(
      (
        await requireJson<{ revenue: { amount: string } }>(
          await admin.request.get(dashboardPath),
        )
      ).revenue.amount,
    );
  const initialRevenue = await revenue();

  await technician.goto(orderPage);
  const finish = technician.getByRole("button", {
    name: "Finalizar OS",
    exact: true,
  });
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
  technician.once("dialog", (dialog) => dialog.accept());
  await finish.click();
  await expect(technician.getByText(/Finalizada · Diagnóstico/)).toBeVisible();
  await expect(
    technician.getByRole("link", { name: "Agendar próxima manutenção" }),
  ).toHaveCount(0);
  expect(
    (
      await technician.request.get(`/api/v1/orders/${order.id}/fiscal`)
    ).status(),
  ).toBe(403);
  await expect.poll(revenue).toBeGreaterThanOrEqual(initialRevenue + 95);

  await admin.goto(orderPage);
  const estimate = mobile ? 869.31 : 947.83;
  await admin.getByRole("link", { name: "Agendar próxima manutenção" }).click();
  await admin.getByRole("button", { name: "Agendar retorno" }).click();
  await expect(
    admin.getByText("Informe a data da próxima manutenção."),
  ).toBeVisible();
  await admin
    .getByLabel("Data da próxima manutenção")
    .fill(localDate.format(new Date(Date.now() + 2 * 86_400_000)));
  await admin.getByLabel("Intervalo em dias (opcional)").fill("90");
  await admin
    .getByLabel("Valor estimado em R$ (opcional)")
    .fill(String(estimate).replace(".", ","));
  await admin
    .getByLabel("Observação interna (opcional)")
    .fill("Manutenção de ensaio");
  await admin.getByRole("button", { name: "Agendar retorno" }).click();
  await expect(
    admin.getByRole("status").filter({ hasText: "Retorno agendado." }),
  ).toBeVisible();
  const reminderPage = new URL(admin.url()).pathname;
  const reminderApi = reminderPage.replace(
    "/recorrencia/",
    "/api/v1/recurrence/",
  );
  await expect(
    admin.getByRole("link", { name: `OS-${order.number}`, exact: true }),
  ).toHaveAttribute("href", orderPage);
  await admin.getByLabel("Canal simulado").selectOption("email");
  await admin.getByRole("button", { name: "Simular lembrete" }).click();
  await expect(admin.getByText("Mensagem simulada registrada.")).toBeVisible();
  await admin
    .getByRole("link", { name: "Ver histórico de notificações" })
    .click();
  await expect(admin.getByText(/E-mail · SIMULADO/)).toBeVisible();
  await expect(
    admin.getByText("Simulação — nenhuma mensagem enviada."),
  ).toBeVisible();

  await admin.goto("/dashboard");
  await admin.getByLabel("Período dos indicadores").selectOption("90");
  await admin.getByRole("button", { name: "Aplicar período" }).click();
  await expect(admin).toHaveURL(/period=90/);
  await expect(
    admin.getByText("Faturamento gerencial", { exact: true }),
  ).toBeVisible();
  await expect(admin.locator("svg.recharts-surface").first()).toBeVisible();
  await admin.getByText("Valores por mês", { exact: true }).click();
  expect(
    await admin.evaluate(() => document.documentElement.scrollWidth),
  ).toBeLessThanOrEqual(admin.viewportSize()!.width);
  const dashboard = await requireJson<{
    forecast: { estimated_amount: string };
  }>(await admin.request.get(dashboardPath));
  expect(Number(dashboard.forecast.estimated_amount)).toBeGreaterThanOrEqual(
    estimate,
  );
  await admin.getByRole("link", { name: "Consultar agenda" }).click();
  await admin.getByLabel("Período da agenda").selectOption("7");
  await admin.getByRole("button", { name: "Filtrar agenda" }).click();
  const agendaItem = admin
    .getByRole("listitem")
    .filter({ hasText: brl.format(estimate).replace(/\u00a0/g, " ") });
  await expect(agendaItem.getByRole("link")).toHaveAttribute(
    "href",
    reminderPage,
  );
  await agendaItem.getByRole("link").click();

  await admin.getByRole("link", { name: "Gerar nova OS" }).click();
  await admin.getByLabel("Orçamento", { exact: true }).selectOption("none");
  const amount = mobile ? 113.35 : 127.55;
  await admin
    .getByLabel("Valor do serviço em R$ (opcional)")
    .fill(String(amount).replace(".", ","));
  await admin.getByLabel("Modelo de fluxo").selectOption(order.workflowId);
  await admin.getByRole("button", { name: "Gerar nova OS" }).click();
  await expect(
    admin.getByRole("link", { name: "Consultar retorno de origem" }),
  ).toHaveAttribute("href", reminderPage);
  const newOrderPath = new URL(admin.url()).pathname;
  const newOrderId = newOrderPath.split("/").at(-1);
  expect(newOrderPath).not.toBe(orderPage);
  const retry = await requireJson<{ id: string }>(
    await admin.request.post(reminderApi + "/convert", {
      headers,
      data: {
        workflow_id: order.workflowId,
        without_quote: true,
        service_amount: String(amount),
      },
    }),
  );
  expect(retry.id).toBe(newOrderId);
  const beforeNewFinish = await revenue();
  await admin
    .getByRole("link", { name: "Consultar retorno de origem" })
    .click();
  await expect(admin.getByText("OS aberta", { exact: true })).toBeVisible();
  await expect(
    admin.getByRole("link", { name: /OS-\d+/ }).filter({ hasText: /OS-/ }),
  ).toHaveCount(2);

  await technician.goto(newOrderPath);
  technician.once("dialog", (dialog) => dialog.accept());
  await technician
    .getByRole("button", { name: "Finalizar OS", exact: true })
    .click();
  await expect(technician.getByText(/Finalizada · Diagnóstico/)).toBeVisible();
  await expect
    .poll(revenue)
    .toBeGreaterThanOrEqual(
      (Math.round(beforeNewFinish * 100) + Math.round(amount * 100)) / 100,
    );
  await admin.reload();
  const program = admin
    .getByRole("heading", { name: "Programação e histórico" })
    .locator("..");
  await expect(program.getByText("Concluído", { exact: true })).toBeVisible();
  await program.locator(`a[href="${newOrderPath}"]`).click();
  await admin.getByRole("button", { name: "Simular atualização" }).click();
  await expect(admin.getByText("Mensagem simulada registrada.")).toBeVisible();
  await admin
    .getByRole("link", { name: "Ver histórico de notificações" })
    .click();
  await expect(admin.getByText(/WhatsApp · SIMULADO/)).toBeVisible();
  await admin.goto(newOrderPath);
  await admin.getByLabel("Tipo de documento simulado").selectOption("nfse");
  await admin.getByRole("button", { name: "Simular emissão" }).click();
  const reference = admin.getByText(/^SIMULACAO-[A-F0-9]{32}$/);
  await expect(reference).toBeVisible();
  const recorded = await reference.textContent();
  await admin.reload();
  await expect(
    admin.getByText("Simulação — nenhum documento fiscal válido emitido."),
  ).toBeVisible();
  await expect(reference).toHaveText(recorded!);
  expect(
    await admin.evaluate(() => document.documentElement.scrollWidth),
  ).toBeLessThanOrEqual(admin.viewportSize()!.width);

  await admin.goto("/recorrencia");
  await admin.getByRole("link", { name: "Clientes inativos" }).click();
  await expect(admin.getByLabel("Limiar de inatividade em dias")).toHaveValue(
    "180",
  );
  await admin.getByRole("link", { name: "Sem OS finalizada" }).click();
  await expect(
    admin.getByRole("link", { name: "Frota Aurora (Fictícia)" }),
  ).toBeVisible();

  await admin
    .getByRole("link", { name: "Agenda de retornos", exact: true })
    .last()
    .click();
  await admin.getByRole("link", { name: "Agendar retorno" }).click();
  const equipment = admin.getByLabel("Cliente e equipamento");
  const sample = await equipment
    .getByRole("option", { name: /DEMO-CLIMA-01/ })
    .getAttribute("value");
  await equipment.selectOption(sample!);
  await admin
    .getByLabel("Serviço do retorno")
    .selectOption({ label: "Limpeza de ar-condicionado split" });
  await admin
    .getByLabel("Data da próxima manutenção")
    .fill(localDate.format(new Date(Date.now() + 86_400_000)));
  await admin.getByRole("button", { name: "Agendar retorno" }).click();
  await expect(
    admin.getByText("Sem estimativa", { exact: true }),
  ).toBeVisible();
  admin.once("dialog", (dialog) => dialog.accept());
  await admin.getByRole("button", { name: "Cancelar retorno" }).click();
  await expect(admin.getByText("Cancelado", { exact: true })).toBeVisible();
}
