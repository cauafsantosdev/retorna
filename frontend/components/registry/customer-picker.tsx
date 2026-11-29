import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { inlineLink, Pagination } from "@/components/registry/list";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import type { Customer, Page } from "@/lib/registry";

export function CustomerPicker({
  result,
  query,
}: {
  result: Page<Customer>;
  query: URLSearchParams;
}) {
  return (
    <div className="max-w-3xl">
      <Link
        href="/equipamentos"
        className={`${inlineLink} inline-flex min-h-11 items-center gap-2 text-sm`}
      >
        <ArrowLeft aria-hidden="true" className="size-4" />
        Equipamentos
      </Link>
      <h1 className="mt-2 text-3xl font-semibold">Selecione o cliente</h1>
      <form
        action="/equipamentos/novo"
        method="get"
        role="search"
        className="mt-6 flex flex-wrap items-end gap-3 rounded-xl border border-border bg-card p-4"
      >
        <label className="grid min-w-[min(100%,13rem)] flex-1 gap-1.5 text-sm font-medium">
          Buscar cliente
          <Input
            name="q"
            type="search"
            maxLength={120}
            defaultValue={query.get("q") ?? ""}
          />
        </label>
        <Button type="submit">Buscar</Button>
      </form>
      {result.items.length ? (
        <ul className="mt-5 divide-y divide-border rounded-xl border border-border bg-card">
          {result.items.map((customer) => (
            <li key={customer.id}>
              <Link
                className={`${inlineLink} block min-h-11 p-4 break-words`}
                href={`/equipamentos/novo?customer_id=${customer.id}`}
              >
                {customer.name}
              </Link>
            </li>
          ))}
        </ul>
      ) : (
        <p className="mt-5 text-muted-foreground">
          Nenhum cliente ativo encontrado.{" "}
          <Link className={inlineLink} href="/clientes/novo">
            Cadastrar cliente
          </Link>
        </p>
      )}
      <Pagination
        href="/equipamentos/novo"
        query={query}
        page={result.page}
        pageSize={result.page_size}
        total={result.total}
      />
    </div>
  );
}
