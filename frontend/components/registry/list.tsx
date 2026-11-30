import Link from "next/link";
import { ChevronLeft, ChevronRight, Plus, Search } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  catalogKinds,
  currency,
  directories,
  recordName,
  type Directory,
  type Page,
  type RegistryRecord,
} from "@/lib/registry";

export const controlClass =
  "h-12 min-w-0 rounded-lg border border-input bg-card px-3 text-base outline-offset-2 focus-visible:outline-2 focus-visible:outline-ring";
export const linkClass =
  "inline-flex min-h-11 items-center justify-center gap-2 rounded-lg border border-input bg-card px-4 py-2 text-sm font-semibold hover:bg-muted focus-visible:outline-2 focus-visible:outline-ring";
export const primaryLinkClass =
  "inline-flex min-h-11 items-center justify-center gap-2 rounded-lg bg-primary px-4 py-2 text-sm font-semibold text-white hover:bg-primary/90 focus-visible:outline-2 focus-visible:outline-ring";
export const inlineLink =
  "font-semibold text-primary underline-offset-4 hover:underline focus-visible:outline-2 focus-visible:outline-ring";

export function RecordStatus({ archived }: { archived: boolean }) {
  return (
    <span
      className={`inline-flex shrink-0 rounded-full px-2.5 py-1 text-sm font-semibold whitespace-nowrap ${archived ? "bg-muted text-muted-foreground" : "bg-primary/10 text-primary"}`}
    >
      {archived ? "Arquivado" : "Ativo"}
    </span>
  );
}

export function Pagination({
  href,
  query,
  page,
  pageSize,
  total,
}: {
  href: string;
  query: URLSearchParams;
  page: number;
  pageSize: number;
  total: number;
}) {
  const lastPage = Math.max(1, Math.ceil(total / pageSize));
  function url(target: number) {
    const params = new URLSearchParams(query);
    params.set("page", String(target));
    return `${href}?${params}`;
  }
  return (
    <nav
      aria-label="Paginação"
      className="mt-5 flex flex-wrap items-center justify-between gap-3"
    >
      <p className="text-sm text-muted-foreground">
        {total} {total === 1 ? "resultado" : "resultados"}
        {total > 0 && ` · Página ${page} de ${lastPage}`}
      </p>
      <div className="flex flex-wrap gap-2">
        {page > 1 && (
          <Link href={url(Math.min(page - 1, lastPage))} className={linkClass}>
            <ChevronLeft aria-hidden="true" className="size-4" />
            Anterior
          </Link>
        )}
        {page < lastPage && (
          <Link href={url(page + 1)} className={linkClass}>
            Próxima
            <ChevronRight aria-hidden="true" className="size-4" />
          </Link>
        )}
      </div>
    </nav>
  );
}

function metadata(record: RegistryRecord): [string, string] {
  if ("customer" in record) return [record.category, record.customer.name];
  if ("kind" in record)
    return [
      catalogKinds[record.kind],
      currency.format(Number(record.unit_price)),
    ];
  return [record.email || "—", record.phone || "—"];
}

export function DirectoryList({
  directory,
  result,
  query,
  writable,
  customerName,
}: {
  directory: Directory;
  result: Page<RegistryRecord>;
  query: URLSearchParams;
  writable: boolean;
  customerName?: string;
}) {
  const config = directories[directory];
  const customerId = query.get("customer_id");
  const headers =
    directory === "clientes"
      ? ["E-mail", "Telefone"]
      : directory === "equipamentos"
        ? ["Categoria", "Cliente"]
        : ["Tipo", "Preço unitário"];
  const createHref = customerId
    ? `${config.href}/novo?customer_id=${customerId}`
    : `${config.href}/novo`;
  return (
    <div className="max-w-5xl">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-3xl font-semibold tracking-tight sm:text-4xl">
            {config.title}
          </h1>
          <p className="mt-2 text-muted-foreground">{config.description}</p>
        </div>
        {writable && (
          <Link className={primaryLinkClass} href={createHref}>
            <Plus aria-hidden="true" className="size-4" />
            {config.create}
          </Link>
        )}
      </div>
      {customerName && (
        <div className="mt-5 flex flex-wrap items-center gap-3 rounded-xl border border-border bg-card p-3 text-sm">
          <span>
            Cliente: <strong>{customerName}</strong>
          </span>
          <Link href={config.href} className={inlineLink}>
            Remover filtro de cliente
          </Link>
        </div>
      )}
      <form
        action={config.href}
        method="get"
        role="search"
        className="mt-6 grid gap-3 rounded-2xl border border-border bg-card p-4 sm:flex sm:flex-wrap sm:items-end"
      >
        {customerId && (
          <input type="hidden" name="customer_id" value={customerId} />
        )}
        <label className="grid min-w-0 gap-1.5 text-sm font-medium sm:min-w-[13rem] sm:flex-1">
          Buscar{" "}
          <Input
            name="q"
            type="search"
            maxLength={120}
            defaultValue={query.get("q") ?? ""}
          />
        </label>
        <label className="grid min-w-0 gap-1.5 text-sm font-medium">
          Situação
          <select
            name="status"
            defaultValue={query.get("status") ?? "active"}
            className={controlClass}
          >
            <option value="active">Ativos</option>
            <option value="archived">Arquivados</option>
            <option value="all">Todos</option>
          </select>
        </label>
        {directory === "catalogo" && (
          <label className="grid min-w-0 gap-1.5 text-sm font-medium">
            Tipo
            <select
              name="kind"
              defaultValue={query.get("kind") ?? ""}
              className={controlClass}
            >
              <option value="">Todos os tipos</option>
              {Object.entries(catalogKinds).map(([value, label]) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ))}
            </select>
          </label>
        )}
        <Button type="submit" className="h-12 justify-self-start">
          <Search aria-hidden="true" className="size-4" />
          Aplicar filtros
        </Button>
      </form>
      {result.items.length === 0 ? (
        <p className="mt-6 rounded-xl border border-border bg-card p-6 text-muted-foreground">
          Nenhum cadastro encontrado com estes filtros.
        </p>
      ) : (
        <>
          <div className="mt-6 hidden rounded-2xl border border-border bg-card md:block">
            <table className="w-full table-fixed text-left text-sm">
              <thead className="border-b border-border text-muted-foreground">
                <tr>
                  <th scope="col" className="w-[36%] px-4 py-3">
                    Nome
                  </th>
                  {headers.map((header) => (
                    <th key={header} scope="col" className="px-3 py-3">
                      {header}
                    </th>
                  ))}
                  <th scope="col" className="w-28 px-3 py-3">
                    Situação
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {result.items.map((record) => {
                  const [first, second] = metadata(record);
                  return (
                    <tr key={record.id}>
                      <th scope="row" className="px-4 py-3 break-words">
                        <Link
                          href={`${config.href}/${record.id}`}
                          className={inlineLink}
                        >
                          {recordName(record)}
                        </Link>
                      </th>
                      <td className="px-3 py-3 break-words">{first}</td>
                      <td className="px-3 py-3 break-words">{second}</td>
                      <td className="px-3 py-3">
                        <RecordStatus archived={Boolean(record.archived_at)} />
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <ul className="mt-6 grid gap-3 md:hidden" aria-label={config.title}>
            {result.items.map((record) => {
              const [first, second] = metadata(record);
              return (
                <li
                  key={record.id}
                  className="grid gap-2 rounded-xl border border-border bg-card p-4"
                >
                  <div className="flex items-center justify-between gap-2">
                    <Link
                      href={`${config.href}/${record.id}`}
                      className={`${inlineLink} grid min-h-11 min-w-0 content-center break-words`}
                    >
                      {recordName(record)}
                    </Link>
                    <RecordStatus archived={Boolean(record.archived_at)} />
                  </div>
                  <p className="break-words text-sm text-muted-foreground">
                    {first} · {second}
                  </p>
                </li>
              );
            })}
          </ul>
        </>
      )}
      <Pagination
        href={config.href}
        query={query}
        page={result.page}
        pageSize={result.page_size}
        total={result.total}
      />
    </div>
  );
}
