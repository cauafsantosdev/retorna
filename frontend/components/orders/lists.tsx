import Link from "next/link";
import type { ReactNode } from "react";
import { Button } from "@/components/ui/button";
import {
  controlClass,
  inlineLink,
  Pagination,
  primaryLinkClass,
} from "@/components/registry/list";
import { type SearchParams, uuidPattern } from "@/lib/registry.server";
import type { Customer, Page } from "@/lib/registry";

export type Owner = Pick<Customer, "id" | "name">;
export function filters(
  params: SearchParams,
  statuses: Record<string, string>,
) {
  const query = new URLSearchParams();
  if (
    typeof params.status === "string" &&
    Object.hasOwn(statuses, params.status)
  )
    query.set("status", params.status);
  for (const key of ["customer_id", "equipment_id"]) {
    const value = params[key];
    if (typeof value === "string" && uuidPattern.test(value))
      query.set(key, value);
  }
  if (typeof params.q === "string" && params.q.trim())
    query.set("q", params.q.trim().slice(0, 120));
  if (
    typeof params.page === "string" &&
    /^\d{1,6}$/.test(params.page) &&
    +params.page >= 1 &&
    +params.page <= 100000
  )
    query.set("page", params.page);
  return query;
}

export function OperationsList<T extends { id: string }>({
  title,
  href,
  create,
  query,
  result,
  statuses,
  customers,
  search,
  render,
}: {
  title: string;
  href: string;
  create?: { label: string; href: string };
  query: URLSearchParams;
  result: Page<T>;
  statuses: Record<string, string>;
  customers: Owner[];
  search?: boolean;
  render: (row: T) => { label: string; description: ReactNode; status: string };
}) {
  return (
    <div className="max-w-5xl">
      <header className="flex flex-wrap items-center justify-between gap-4">
        <h1 className="text-3xl font-semibold">{title}</h1>
        {create && (
          <Link className={primaryLinkClass} href={create.href}>
            {create.label}
          </Link>
        )}
      </header>
      <form
        action={href}
        className="my-5 grid gap-3 rounded-xl border border-border bg-card p-4 sm:flex sm:flex-wrap sm:items-end"
      >
        {search && (
          <label className="grid min-w-0 gap-1 text-sm">
            Buscar
            <input
              className={controlClass}
              type="search"
              name="q"
              maxLength={120}
              defaultValue={query.get("q") ?? ""}
              placeholder="Número, cliente ou serviço"
            />
          </label>
        )}
        <label className="grid min-w-0 gap-1 text-sm">
          Cliente
          <select
            name="customer_id"
            className={controlClass}
            defaultValue={query.get("customer_id") ?? ""}
          >
            <option value="">Todos</option>
            {customers.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
        </label>
        <label className="grid gap-1 text-sm">
          Situação
          <select
            className={controlClass}
            name="status"
            defaultValue={query.get("status") ?? ""}
          >
            <option value="">Todas</option>
            {Object.entries(statuses).map(([s, label]) => (
              <option key={s} value={s}>
                {label}
              </option>
            ))}
          </select>
        </label>
        {query.has("equipment_id") && (
          <input
            type="hidden"
            name="equipment_id"
            value={query.get("equipment_id")!}
          />
        )}
        <Button type="submit" className="justify-self-start">
          Aplicar filtros
        </Button>
        <Link
          className={
            inlineLink + " inline-flex min-h-11 items-center justify-self-start"
          }
          href={href}
        >
          Limpar filtros
        </Link>
      </form>
      <ul className="grid gap-3">
        {result.items.map((row) => {
          const { label, description, status } = render(row);
          return (
            <li
              key={row.id}
              className="flex flex-wrap items-start justify-between gap-2 rounded-xl border border-border bg-card p-4"
            >
              <div className="min-w-0 break-words">
                <Link
                  className={inlineLink + " text-lg font-semibold"}
                  href={`${href}/${row.id}`}
                >
                  {label}
                </Link>
                <p>{description}</p>
              </div>
              <span className="rounded-lg bg-muted px-3 py-1 text-sm">
                {status}
              </span>
            </li>
          );
        })}
      </ul>
      {!result.total && <p>Nenhum resultado para esta consulta.</p>}
      <Pagination
        href={href}
        query={query}
        page={result.page}
        pageSize={result.page_size}
        total={result.total}
      />
    </div>
  );
}
