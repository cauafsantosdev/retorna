import Link from "next/link";
import { AccessDenied } from "@/components/access-denied";
import { ReminderActions } from "@/components/recurrence/reminder-actions";
import { NotificationSimulation } from "@/components/recurrence/simulations";
import { inlineLink } from "@/components/registry/list";
import { orderLabels } from "@/lib/operations";
import { operation } from "@/lib/operations.server";
import {
  civilDate,
  reminderStatuses,
  type ReminderDetail,
} from "@/lib/recurrence";
import { currency, dateTime } from "@/lib/registry";
import { requireSession } from "@/lib/session.server";

export default async function ReminderPage({
  params,
  searchParams,
}: PageProps<"/recorrencia/[id]">) {
  const session = await requireSession();
  if (!session.permissions.includes("recurrence:manage"))
    return <AccessDenied />;
  const item = await operation<ReminderDetail>(
    "/recurrence",
    (await params).id,
  );
  const scheduled =
    (await searchParams).agendado === "1" && item.status === "scheduled";
  return (
    <div className="max-w-3xl">
      <Link className={inlineLink} href="/recorrencia">
        Agenda de retornos
      </Link>
      <h1 className="mt-4 text-3xl font-semibold break-words">
        {item.service_name}
      </h1>
      <p className="mt-2 break-words">
        {item.customer_name} · {item.equipment_name}
      </p>
      {scheduled && (
        <p className="mt-3 text-primary" role="status">
          Retorno agendado.
        </p>
      )}
      <section className="mt-5 grid gap-5 rounded-xl border border-border bg-card p-5 sm:p-7">
        <h2 className="text-xl font-semibold">Programação e histórico</h2>
        <dl className="grid gap-4 sm:grid-cols-2">
          <div>
            <dt className="font-medium">Data da manutenção</dt>
            <dd>
              <time dateTime={item.due_date}>{civilDate(item.due_date)}</time>
            </dd>
          </div>
          <div>
            <dt className="font-medium">Situação</dt>
            <dd>{reminderStatuses[item.status]}</dd>
          </div>
          <div>
            <dt className="font-medium">Intervalo</dt>
            <dd>
              {item.interval_days === null
                ? "Não informado"
                : `${item.interval_days} dias`}
            </dd>
          </div>
          <div>
            <dt className="font-medium">Valor estimado</dt>
            <dd>
              {item.estimated_amount === null
                ? "Sem estimativa"
                : currency.format(item.estimated_amount)}
            </dd>
          </div>
          {item.source_order && (
            <div>
              <dt className="font-medium">OS de origem</dt>
              <dd>
                <Link
                  className={inlineLink}
                  href={`/ordens/${item.source_order.id}`}
                >
                  OS-{item.source_order.number}
                </Link>
              </dd>
            </div>
          )}
          {item.generated_order && (
            <div>
              <dt className="font-medium">OS do retorno</dt>
              <dd>
                <Link
                  className={inlineLink}
                  href={`/ordens/${item.generated_order.id}`}
                >
                  OS-{item.generated_order.number}
                </Link>{" "}
                · {orderLabels[item.generated_order.status]}
              </dd>
            </div>
          )}
          {item.resolved_at && (
            <div>
              <dt className="font-medium">Encerramento do retorno</dt>
              <dd>{dateTime.format(new Date(item.resolved_at))}</dd>
            </div>
          )}
          {item.note && (
            <div className="sm:col-span-2">
              <dt className="font-medium">Observação interna</dt>
              <dd className="break-words whitespace-pre-wrap">{item.note}</dd>
            </div>
          )}
        </dl>
        <ReminderActions
          key={item.id}
          reminder={item}
          csrf={session.csrf_token}
        />
      </section>
      {session.permissions.includes("notifications:manage") && (
        <NotificationSimulation
          path={`/recurrence/${item.id}/notifications`}
          history={`/notificacoes?reminder_id=${item.id}`}
          csrf={session.csrf_token}
          kind="reminder"
          enabled={item.status === "scheduled"}
        />
      )}
    </div>
  );
}
