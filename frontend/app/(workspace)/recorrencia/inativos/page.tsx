import Link from "next/link";
import { AccessDenied } from "@/components/access-denied";
import { InactivitySettings } from "@/components/recurrence/inactivity-settings";
import {
  inlineLink,
  linkClass,
  Pagination,
  primaryLinkClass,
} from "@/components/registry/list";
import {
  civilDate,
  inactivityStatuses,
  queryFilters,
  type InactivityRow,
} from "@/lib/recurrence";
import type { Page } from "@/lib/registry";
import { requireSession, serverRead } from "@/lib/session.server";

export default async function Inactivity({
  searchParams,
}: PageProps<"/recorrencia/inativos">) {
  const session = await requireSession();
  if (!session.permissions.includes("recurrence:manage"))
    return <AccessDenied />;
  const query = queryFilters(await searchParams, {
    status: inactivityStatuses,
  });
  const status = query.get("status") ?? "inactive";
  const [data, settings] = await Promise.all([
    serverRead<Page<InactivityRow>>(`/recurrence/inactivity?${query}`),
    serverRead<{ inactivity_days: number }>("/recurrence/settings"),
  ]);
  return (
    <div className="max-w-3xl">
      <Link className={inlineLink} href="/recorrencia">
        Agenda de retornos
      </Link>
      <h1 className="mt-4 text-3xl font-semibold">Inatividade de clientes</h1>
      <section className="mt-5 rounded-xl border border-border bg-card p-5">
        <p>
          Clientes ativos no cadastro com última OS finalizada há pelo menos{" "}
          {settings.inactivity_days} dias.
        </p>
        {session.permissions.includes("recurrence:settings") && (
          <InactivitySettings
            days={settings.inactivity_days}
            csrf={session.csrf_token}
          />
        )}
      </section>
      <nav
        aria-label="Histórico de atendimento"
        className="mt-5 flex flex-wrap gap-2"
      >
        {Object.entries(inactivityStatuses).map(([value, label]) => (
          <Link
            key={value}
            href={`/recorrencia/inativos?status=${value}`}
            aria-current={status === value ? "page" : undefined}
            className={status === value ? primaryLinkClass : linkClass}
          >
            {label}
          </Link>
        ))}
      </nav>
      {data.items.length ? (
        <ul className="mt-5 divide-y divide-border rounded-xl border border-border bg-card">
          {data.items.map((row) => (
            <li key={row.id} className="grid gap-1 p-4">
              <Link className={inlineLink} href={`/clientes/${row.id}`}>
                {row.name}
              </Link>
              <p className="text-sm text-muted-foreground">
                {row.last_finished_on
                  ? `Última OS finalizada em ${civilDate(row.last_finished_on)}`
                  : "Sem histórico de finalização"}
              </p>
            </li>
          ))}
        </ul>
      ) : (
        <p className="mt-5 text-muted-foreground">
          Nenhum cliente nesta situação.
        </p>
      )}
      <Pagination
        href="/recorrencia/inativos"
        query={query}
        page={data.page}
        pageSize={data.page_size}
        total={data.total}
      />
    </div>
  );
}
