import Link from "next/link";
import { AccessDenied } from "@/components/access-denied";
import {
  controlClass,
  inlineLink,
  linkClass,
  Pagination,
  primaryLinkClass,
} from "@/components/registry/list";
import { Button } from "@/components/ui/button";
import {
  civilDate,
  queryFilters,
  reminderStatuses,
  type Reminder,
  windows,
} from "@/lib/recurrence";
import { currency, type Page } from "@/lib/registry";
import { requireSession, serverRead } from "@/lib/session.server";

export default async function Agenda({
  searchParams,
}: PageProps<"/recorrencia">) {
  const session = await requireSession();
  if (!session.permissions.includes("recurrence:manage"))
    return <AccessDenied />;
  const query = queryFilters(await searchParams, {
    window: windows,
    status: reminderStatuses,
  });
  const result = await serverRead<Page<Reminder>>(`/recurrence?${query}`);
  return (
    <div className="max-w-5xl">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-3xl font-semibold tracking-tight sm:text-4xl">
            Agenda de retornos
          </h1>
          <p className="mt-2 text-muted-foreground">
            Acompanhe a próxima manutenção e abra uma nova OS quando o cliente
            retornar.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link className={linkClass} href="/recorrencia/inativos">
            Clientes inativos
          </Link>
          <Link className={primaryLinkClass} href="/recorrencia/nova">
            Agendar retorno
          </Link>
        </div>
      </div>
      <form
        action="/recorrencia"
        method="get"
        className="mt-6 grid items-end gap-3 rounded-xl border border-border bg-card p-4 sm:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto]"
      >
        <label className="grid gap-1.5 text-sm font-medium">
          Período da agenda
          <select
            className={controlClass}
            name="window"
            defaultValue={query.get("window") ?? "30"}
          >
            {Object.entries(windows).map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </select>
        </label>
        <label className="grid gap-1.5 text-sm font-medium">
          Situação do retorno
          <select
            className={controlClass}
            name="status"
            defaultValue={query.get("status") ?? ""}
          >
            <option value="">Todas as situações</option>
            {Object.entries(reminderStatuses).map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </select>
        </label>
        <Button type="submit">Filtrar agenda</Button>
      </form>
      {result.items.length ? (
        <ul className="mt-5 grid gap-3">
          {result.items.map((row) => (
            <li
              key={row.id}
              className="grid min-w-0 gap-3 rounded-xl border border-border bg-card p-4 break-words sm:grid-cols-[7rem_minmax(0,1fr)_minmax(0,9rem)] sm:items-center"
            >
              <p className="font-semibold">
                <time dateTime={row.due_date}>{civilDate(row.due_date)}</time>
              </p>
              <div>
                <Link
                  href={`/recorrencia/${row.id}`}
                  className={`${inlineLink} inline-block min-h-8 py-1`}
                >
                  {row.service_name}
                </Link>
                <p className="text-sm text-muted-foreground">
                  {row.customer_name} · {row.equipment_name}
                </p>
              </div>
              <div className="text-sm">
                <p className="font-medium">{reminderStatuses[row.status]}</p>
                <p className="text-muted-foreground">
                  {row.estimated_amount === null
                    ? "Sem estimativa"
                    : currency.format(row.estimated_amount)}
                </p>
              </div>
            </li>
          ))}
        </ul>
      ) : (
        <p className="mt-5 rounded-xl border border-border bg-card p-5 text-muted-foreground">
          Nenhum retorno nos filtros selecionados.
        </p>
      )}
      <Pagination
        href="/recorrencia"
        query={query}
        page={result.page}
        pageSize={result.page_size}
        total={result.total}
      />
    </div>
  );
}
