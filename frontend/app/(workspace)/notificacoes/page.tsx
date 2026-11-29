import Link from "next/link";
import { AccessDenied } from "@/components/access-denied";
import {
  controlClass,
  inlineLink,
  Pagination,
} from "@/components/registry/list";
import { Button } from "@/components/ui/button";
import {
  channels,
  messageKinds,
  queryFilters,
  type NotificationRecord,
} from "@/lib/recurrence";
import type { Page } from "@/lib/registry";
import { dateTime } from "@/lib/registry";
import { uuidPattern } from "@/lib/registry.server";
import { requireSession, serverRead } from "@/lib/session.server";

export default async function Notifications({
  searchParams,
}: PageProps<"/notificacoes">) {
  const session = await requireSession();
  if (!session.permissions.includes("notifications:manage"))
    return <AccessDenied />;
  const params = await searchParams;
  const query = queryFilters(params, { kind: messageKinds, channel: channels });
  for (const name of ["order_id", "reminder_id"]) {
    const value = params[name];
    if (typeof value === "string" && uuidPattern.test(value))
      query.set(name, value);
  }
  const related = query.has("order_id") || query.has("reminder_id");
  const result = await serverRead<Page<NotificationRecord>>(
    `/notifications?${query}`,
  );
  return (
    <div className="max-w-4xl">
      <h1 className="text-3xl font-semibold tracking-tight sm:text-4xl">
        Histórico de notificações
      </h1>
      <p className="mt-2 text-muted-foreground">
        Simulação — nenhuma mensagem enviada.
      </p>
      {related && (
        <p className="mt-3">
          Exibindo registros do atendimento selecionado.{" "}
          <Link className={inlineLink} href="/notificacoes">
            Ver todo o histórico
          </Link>
        </p>
      )}
      <form
        action="/notificacoes"
        method="get"
        className="mt-5 grid items-end gap-3 rounded-xl border border-border bg-card p-4 sm:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto]"
      >
        {["order_id", "reminder_id"].map(
          (key) =>
            query.has(key) && (
              <input
                key={key}
                type="hidden"
                name={key}
                value={query.get(key)!}
              />
            ),
        )}
        <label className="grid gap-1.5 text-sm font-medium">
          Tipo de mensagem
          <select
            name="kind"
            className={controlClass}
            defaultValue={query.get("kind") ?? ""}
          >
            <option value="">Todos os tipos</option>
            {Object.entries(messageKinds).map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </select>
        </label>
        <label className="grid gap-1.5 text-sm font-medium">
          Canal
          <select
            name="channel"
            className={controlClass}
            defaultValue={query.get("channel") ?? ""}
          >
            <option value="">Todos os canais</option>
            {Object.entries(channels).map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </select>
        </label>
        <Button type="submit">Filtrar registros</Button>
      </form>
      {result.items.length ? (
        <ul className="mt-5 grid gap-3">
          {result.items.map((row) => (
            <li
              key={row.id}
              className="grid gap-2 rounded-xl border border-border bg-card p-5 break-words"
            >
              <h2 className="font-semibold">{row.subject}</h2>
              <p className="text-sm text-muted-foreground">
                {channels[row.channel]} · {row.status} ·{" "}
                {dateTime.format(new Date(row.created_at))} · {row.actor_name}
              </p>
              <p>{row.content}</p>
              {row.order_id && (
                <Link className={inlineLink} href={`/ordens/${row.order_id}`}>
                  Consultar OS
                </Link>
              )}
              {row.reminder_id && (
                <Link
                  className={inlineLink}
                  href={`/recorrencia/${row.reminder_id}`}
                >
                  Consultar retorno
                </Link>
              )}
            </li>
          ))}
        </ul>
      ) : (
        <p className="mt-5 text-muted-foreground">
          Nenhuma mensagem simulada encontrada.
        </p>
      )}
      <Pagination
        href="/notificacoes"
        query={query}
        page={result.page}
        pageSize={result.page_size}
        total={result.total}
      />
    </div>
  );
}
