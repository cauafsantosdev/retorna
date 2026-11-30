"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import {
  inlineLink,
  linkClass,
  primaryLinkClass,
} from "@/components/registry/list";
import {
  FiscalSimulation,
  NotificationSimulation,
} from "@/components/recurrence/simulations";
import {
  equipmentLabel,
  eventLabels,
  orderLabels,
  quoteLabels,
  type Flow,
  type ChecklistTemplate,
  type Order,
  type QuoteSummary,
} from "@/lib/operations";
import type { Gallery } from "@/lib/evidence";
import type { LinkStatus } from "@/lib/portal";
import {
  civilDate,
  reminderStatuses,
  type FiscalRecord,
  type OrderReminders,
  type Reminder,
} from "@/lib/recurrence";
import {
  currency,
  dateTime,
  type CatalogItem,
  type Equipment,
} from "@/lib/registry";
import {
  Label,
  Submit,
  heading,
  input,
  panel,
  textarea,
  title,
  useMutation,
} from "./shared";
import { ChecklistSelect, OrderChecklist } from "./checklist";
import { Evidences } from "./evidence";
import { PortalLink } from "./portal-link";

export function OrderForm({
  csrf,
  equipment,
  services,
  flows,
  quotes,
  templates,
  selected,
  reminder,
}: {
  csrf: string;
  equipment: Equipment[];
  services: CatalogItem[];
  flows: Flow[];
  quotes: QuoteSummary[];
  templates: ChecklistTemplate[];
  selected?: string;
  reminder?: Reminder;
}) {
  const router = useRouter();
  const initial = reminder ? undefined : quotes.find((q) => q.id === selected);
  const [equipmentId, setEquipmentId] = useState(
    reminder?.equipment_id ?? initial?.equipment_id ?? "",
  );
  const [quoteId, setQuoteId] = useState(initial?.id ?? "");
  const [serviceId, setServiceId] = useState(reminder?.service_id ?? "");
  const [templateId, setTemplateId] = useState("");
  const mutation = useMutation(csrf);
  return (
    <form
      method="post"
      className={panel}
      onSubmit={(e) => {
        e.preventDefault();
        const data = new FormData(e.currentTarget);
        void mutation.run<Order>(
          reminder ? `/recurrence/${reminder.id}/convert` : "/orders",
          "POST",
          {
            ...(!reminder && {
              equipment_id: equipmentId,
              customer_id: equipment.find((item) => item.id === equipmentId)
                ?.customer.id,
              service_id: serviceId,
            }),
            quote_id: quoteId === "none" ? null : quoteId,
            without_quote: quoteId === "none",
            service_amount:
              String(data.get("service_amount") ?? "")
                .trim()
                .replace(",", ".") || null,
            workflow_id: data.get("workflow"),
            checklist_template_id: templateId || null,
          },
          (o) => router.push(`/ordens/${o.id}`),
        );
      }}
    >
      {reminder ? (
        <div className="grid gap-1 break-words">
          <p>
            {reminder.customer_name} · {reminder.equipment_name}
          </p>
          <p className="font-medium">{reminder.service_name}</p>
          <p className="text-sm text-muted-foreground">
            Manutenção prevista em {civilDate(reminder.due_date)}
          </p>
        </div>
      ) : (
        <Label label="Cliente e equipamento">
          <select
            required
            className={input}
            value={equipmentId}
            onChange={(e) => {
              setEquipmentId(e.target.value);
              setQuoteId("");
            }}
          >
            <option value="">Selecione</option>
            {equipment.map((e) => (
              <option key={e.id} value={e.id}>
                {equipmentLabel(e)}
              </option>
            ))}
          </select>
        </Label>
      )}
      <Label label="Orçamento">
        <select
          required
          className={input}
          value={quoteId}
          onChange={(e) => setQuoteId(e.target.value)}
        >
          <option value="">Selecione</option>
          <option value="none">Serviço sem orçamento</option>
          {quotes
            .filter((q) => q.equipment_id === equipmentId)
            .map((q) => (
              <option value={q.id} key={q.id}>
                ORC-{q.number} · {quoteLabels[q.status]} ·{" "}
                {currency.format(q.total)}
              </option>
            ))}
        </select>
      </Label>
      {quoteId === "none" && (
        <Label label="Valor do serviço em R$ (opcional)">
          <input
            name="service_amount"
            className={input}
            inputMode="decimal"
            pattern="[0-9]{1,10}([,.][0-9]{1,2})?"
            title="Informe um valor com até duas casas decimais."
          />
        </Label>
      )}
      {!reminder && (
        <Label label="Serviço">
          <select
            required
            value={serviceId}
            onChange={(event) => {
              setServiceId(event.target.value);
              setTemplateId("");
            }}
            className={input}
          >
            <option value="">Selecione</option>
            {services.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </select>
        </Label>
      )}
      <Label label="Modelo de fluxo">
        <select required name="workflow" className={input}>
          <option value="">Selecione</option>
          {flows.map((f) => (
            <option key={f.id} value={f.id}>
              {f.name}
            </option>
          ))}
        </select>
      </Label>
      {serviceId && (
        <ChecklistSelect
          templates={templates.filter(
            (template) => template.service_id === serviceId,
          )}
          value={templateId}
          onChange={setTemplateId}
        />
      )}
      <Submit busy={mutation.busy}>
        {reminder ? "Gerar nova OS" : "Abrir ordem de serviço"}
      </Submit>
      {mutation.feedback}
    </form>
  );
}
const notesLabels = {
  diagnosis: "Diagnóstico",
  internal_note: "Observação interna",
  public_note: "Observação pública",
  instructions: "Instruções públicas de retirada ou entrega",
  wait_reason: "Motivo de espera",
};
const localTime = new Intl.DateTimeFormat("sv-SE", {
  timeZone: "America/Sao_Paulo",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
});
function OperationalNotes({
  order,
  csrf,
  saved,
  editable,
}: {
  order: Order;
  csrf: string;
  saved: (o: Order) => void;
  editable: boolean;
}) {
  const mutation = useMutation(csrf);
  return (
    <form
      method="post"
      aria-labelledby="dados-atendimento"
      className={panel}
      onSubmit={(e) => {
        e.preventDefault();
        const data = new FormData(e.currentTarget);
        const due = data.get("due_at");
        void mutation.run<Order>(
          `/orders/${order.id}/notes`,
          "PUT",
          {
            ...Object.fromEntries(data),
            publish_wait_reason: data.has("publish_wait_reason"),
            due_at: due ? `${due}:00-03:00` : null,
          },
          saved,
        );
      }}
    >
      <h2 id="dados-atendimento" className={heading}>
        Dados do atendimento
      </h2>
      <fieldset disabled={!editable} className="grid gap-3 sm:grid-cols-2">
        {Object.entries(notesLabels).map(([name, label]) => (
          <Label key={name} label={label}>
            <textarea
              name={name}
              className={textarea}
              rows={2}
              maxLength={2000}
              defaultValue={order[name as keyof typeof notesLabels]}
            />
          </Label>
        ))}
        <Label label="Prazo informado ao cliente (São Paulo)">
          <input
            type="datetime-local"
            className={input}
            name="due_at"
            defaultValue={
              order.due_at
                ? localTime.format(new Date(order.due_at)).replace(" ", "T")
                : ""
            }
          />
        </Label>
        <label className="flex min-h-11 items-center gap-2 text-sm font-medium">
          <input
            name="publish_wait_reason"
            type="checkbox"
            defaultChecked={order.publish_wait_reason}
            className="size-4 accent-primary"
          />
          Mostrar o motivo de espera no portal
        </label>
      </fieldset>
      {editable && (
        <Submit busy={mutation.busy}>Salvar dados do atendimento</Submit>
      )}
      {mutation.feedback}
    </form>
  );
}
function TransitionForm({
  order,
  csrf,
  saved,
}: {
  order: Order;
  csrf: string;
  saved: (o: Order) => void;
}) {
  const [destination, setDestination] = useState("");
  const mutation = useMutation(csrf);
  const visible = Boolean(
    destination &&
    order.steps[Number(destination)]?.public &&
    order.steps[order.current_step].public,
  );
  return (
    <form
      method="post"
      className={panel}
      onSubmit={(e) => {
        e.preventDefault();
        const data = new FormData(e.currentTarget);
        void mutation.run<Order>(
          `/orders/${order.id}/transition`,
          "POST",
          {
            from_step: order.current_step,
            to_step: Number(destination),
            public: visible && data.has("visible"),
            public_note: String(data.get("public_note") ?? ""),
            internal_note: data.get("internal_note"),
          },
          saved,
        );
      }}
    >
      <h2 id="mudanca-etapa" tabIndex={-1} className={heading}>
        Mudança de etapa
      </h2>
      <Label label="Etapa de destino">
        <select
          required
          className={input}
          value={destination}
          onChange={(e) => setDestination(e.target.value)}
        >
          <option value="">Selecione</option>
          {order.steps.map(
            (s, i) =>
              i !== order.current_step && (
                <option key={i} value={i}>
                  {i + 1}. {s.name} · {s.public ? "Pública" : "Interna"}
                </option>
              ),
          )}
        </select>
      </Label>
      <Label label="Registro interno">
        <textarea name="internal_note" className={textarea} maxLength={2000} />
      </Label>
      {visible && (
        <>
          <label className="flex min-h-11 items-center gap-3">
            <input
              type="checkbox"
              name="visible"
              className="size-5 shrink-0 accent-primary"
            />{" "}
            Permitir exibição desta mudança ao cliente
          </label>
          <Label label="Registro público">
            <textarea
              name="public_note"
              className={textarea}
              maxLength={2000}
            />
          </Label>
        </>
      )}
      <Submit busy={mutation.busy}>Registrar mudança de etapa</Submit>
      {mutation.feedback}
    </form>
  );
}

export function OrderPanel({
  initial,
  csrf,
  permissions,
  gallery,
  templates,
  portalLink,
  reminders,
  fiscal,
}: {
  initial: Order;
  csrf: string;
  permissions: string[];
  gallery: Gallery;
  templates?: ChecklistTemplate[];
  portalLink?: LinkStatus;
  reminders?: OrderReminders;
  fiscal: FiscalRecord | null;
}) {
  const router = useRouter();
  const [order, setOrder] = useState(initial);
  const mutation = useMutation(csrf);
  const refreshQuote = useMutation(csrf);
  const open =
    order.status === "open" && permissions.includes("orders:operate");
  const approval =
    order.quote_status === null || order.quote_status === "approved";
  const checklistPending = order.checklist_items.some(
    (item) => item.required && !item.completed_at,
  );
  const step = order.steps[order.current_step];
  function saveChecklist(result: Order) {
    setOrder((current) => ({
      ...current,
      checklist_template_id: result.checklist_template_id,
      checklist_name: result.checklist_name,
      checklist_locked: result.checklist_locked,
      checklist_items: result.checklist_items,
    }));
  }
  function action(path: string, body?: object) {
    void mutation.run<Order>(
      `/orders/${order.id}/${path}`,
      "POST",
      body,
      (result) => {
        setOrder(result);
        if (path === "finish" || path === "cancel") router.refresh();
      },
    );
  }
  return (
    <div className="max-w-4xl">
      <Link className={linkClass} href="/ordens">
        Ordens de serviço
      </Link>
      <h1 className={title + " mt-4"}>Ordem OS-{order.number}</h1>
      <p>
        {orderLabels[order.status]} · {order.service_name}
      </p>
      <nav aria-label="Seções da OS" className="mt-4 flex flex-wrap gap-2">
        {portalLink && (
          <a href="#portal-link" className={linkClass}>
            Acompanhamento
          </a>
        )}
        {open && order.steps.length > 1 && (
          <a href="#mudanca-etapa" className={linkClass}>
            Etapa
          </a>
        )}
        <a href="#checklist-heading" className={linkClass}>
          Checklist
        </a>
        <a href="#evidence-heading" className={linkClass}>
          Evidências
        </a>
        {open && (
          <a href="#execucao" className={linkClass}>
            Execução
          </a>
        )}
      </nav>
      <section className={panel}>
        <h2 className={heading}>
          {order.customer_name} · {order.equipment_name}
        </h2>
        <p>
          {order.workflow_name} · Etapa {order.current_step + 1} de{" "}
          {order.steps.length}
        </p>
        <p
          className="border-l-4 pl-3 font-semibold"
          style={{ borderColor: step.color }}
        >
          {step.name} · {step.public ? "Pública" : "Interna"}
        </p>
        <p>
          {order.quote_status
            ? `Orçamento ${quoteLabels[order.quote_status].toLowerCase()}`
            : "Serviço sem orçamento"}
        </p>
        {order.quote_id && permissions.includes("quotes:manage") && (
          <Link
            className={linkClass + " justify-self-start"}
            href={`/orcamentos/${order.quote_id}`}
          >
            Consultar orçamento
          </Link>
        )}
        {order.quote_id && order.status === "open" && (
          <div>
            <Button
              variant="outline"
              disabled={refreshQuote.busy}
              onClick={() =>
                void refreshQuote.run<Order>(
                  `/orders/${order.id}`,
                  "GET",
                  undefined,
                  ({ quote_id, quote_status }) =>
                    setOrder((previous) => ({
                      ...previous,
                      quote_id,
                      quote_status,
                    })),
                  "Situação do orçamento atualizada.",
                )
              }
            >
              {refreshQuote.busy
                ? "Atualizando…"
                : "Atualizar situação do orçamento"}
            </Button>
            {refreshQuote.feedback}
          </div>
        )}
        <p>Abertura em {dateTime.format(new Date(order.created_at))}</p>
        {order.started_at && (
          <p>
            Execução iniciada em {dateTime.format(new Date(order.started_at))}
          </p>
        )}
        {order.closed_at && (
          <p>Encerramento em {dateTime.format(new Date(order.closed_at))}</p>
        )}
      </section>
      {portalLink && (
        <PortalLink orderId={order.id} csrf={csrf} initial={portalLink} />
      )}
      {open && order.steps.length > 1 && (
        <TransitionForm
          key={order.current_step}
          order={order}
          csrf={csrf}
          saved={setOrder}
        />
      )}
      <OperationalNotes
        key={order.status}
        order={order}
        csrf={csrf}
        saved={setOrder}
        editable={open}
      />
      <OrderChecklist
        order={order}
        csrf={csrf}
        editable={open}
        templates={templates}
        saved={saveChecklist}
      />
      <Evidences
        initial={gallery}
        path={`/orders/${order.id}/attachments`}
        csrf={csrf}
        editable={open}
        canShare={permissions.includes("evidence:share")}
      />
      {open && (
        <section className={panel}>
          <h2 id="execucao" tabIndex={-1} className={heading}>
            Execução e encerramento
          </h2>
          {!approval && (
            <p>
              A execução e a finalização exigem a aprovação do orçamento
              vinculado.
            </p>
          )}
          {checklistPending && (
            <p>
              Conclua os itens obrigatórios do checklist para finalizar a OS.
            </p>
          )}
          <div className="flex flex-wrap gap-2">
            {!order.started_at && (
              <Button
                disabled={!approval || mutation.busy}
                onClick={() => action("start")}
              >
                Iniciar execução
              </Button>
            )}
            <Button
              variant="outline"
              disabled={!approval || checklistPending || mutation.busy}
              onClick={() => {
                if (
                  window.confirm("Finalizar esta OS e encerrar as alterações?")
                )
                  action("finish");
              }}
            >
              Finalizar OS
            </Button>
          </div>
          {permissions.includes("orders:cancel") && (
            <details>
              <summary className="cursor-pointer py-3">
                Cancelamento da OS
              </summary>
              <form
                method="post"
                className="grid gap-2"
                onSubmit={(e) => {
                  e.preventDefault();
                  const reason = new FormData(e.currentTarget).get("reason");
                  if (window.confirm("Cancelar definitivamente esta OS?"))
                    action("cancel", { reason });
                }}
              >
                <Label label="Motivo do cancelamento">
                  <textarea
                    className={textarea}
                    name="reason"
                    required
                    maxLength={2000}
                  />
                </Label>
                <Button
                  type="submit"
                  variant="outline"
                  disabled={mutation.busy}
                  className="justify-self-start"
                >
                  Cancelar OS
                </Button>
              </form>
            </details>
          )}
        </section>
      )}
      {mutation.feedback}
      {reminders &&
        (order.status === "finished" ||
          reminders.origin ||
          reminders.service_amount !== null) && (
          <section className={panel}>
            <h2 className={heading}>Retornos e próxima manutenção</h2>
            {reminders.origin && (
              <p>
                Atendimento gerado a partir de um retorno.{" "}
                <Link
                  className={inlineLink}
                  href={`/recorrencia/${reminders.origin.id}`}
                >
                  Consultar retorno de origem
                </Link>
              </p>
            )}
            {reminders.service_amount !== null && (
              <p>
                Valor registrado para o serviço sem orçamento:{" "}
                {currency.format(reminders.service_amount)}
              </p>
            )}
            {reminders.next ? (
              <p>
                <Link
                  className={inlineLink}
                  href={`/recorrencia/${reminders.next.id}`}
                >
                  Consultar próxima manutenção
                </Link>
                {" · "}
                {civilDate(reminders.next.due_date)} ·{" "}
                {reminderStatuses[reminders.next.status]}
              </p>
            ) : (
              order.status === "finished" && (
                <Link
                  className={`${primaryLinkClass} justify-self-start`}
                  href={`/recorrencia/nova?origem=${order.id}`}
                >
                  Agendar próxima manutenção
                </Link>
              )
            )}
          </section>
        )}
      {permissions.includes("notifications:manage") && (
        <NotificationSimulation
          path={`/orders/${order.id}/notifications`}
          history={`/notificacoes?order_id=${order.id}`}
          csrf={csrf}
          kind="update"
        />
      )}
      {order.status === "finished" &&
        permissions.includes("fiscal:simulate") && (
          <FiscalSimulation orderId={order.id} initial={fiscal} csrf={csrf} />
        )}
      <section className={panel}>
        <h2 className={heading}>Histórico da OS</h2>
        <ol className="grid gap-4 border-l border-border pl-4">
          {order.events.map((event) => (
            <li key={event.id} className="grid gap-1">
              <strong>{eventLabels[event.action]}</strong>
              <span>
                {event.actor_name} ·{" "}
                {dateTime.format(new Date(event.created_at))} ·{" "}
                {event.public ? "Público" : "Interno"}
              </span>
              {event.to_step !== null && (
                <p>
                  {event.from_step !== null &&
                    `${order.steps[event.from_step].name} → `}
                  {order.steps[event.to_step].name}
                </p>
              )}
              {event.internal_note && (
                <p className="whitespace-pre-wrap break-words">
                  Registro interno · {event.internal_note}
                </p>
              )}
              {event.public_note && (
                <p className="whitespace-pre-wrap break-words">
                  Registro público · {event.public_note}
                </p>
              )}
            </li>
          ))}
        </ol>
      </section>
    </div>
  );
}
