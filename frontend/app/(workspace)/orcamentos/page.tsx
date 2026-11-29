import { OperationsList, filters, type Owner } from "@/components/orders/lists";
import { AccessDenied } from "@/components/access-denied";
import { quoteLabels, type QuoteSummary } from "@/lib/operations";
import { options } from "@/lib/operations.server";
import { currency, type Page as Results } from "@/lib/registry";
import { requireSession, serverRead } from "@/lib/session.server";
export default async function Page({ searchParams }: PageProps<"/orcamentos">) {
  const session = await requireSession();
  if (!session.permissions.includes("quotes:manage")) return <AccessDenied />;
  const query = filters(await searchParams, quoteLabels);
  query.delete("q");
  const [result, customers] = await Promise.all([
    serverRead<Results<QuoteSummary>>(`/quotes?${query}`),
    options<Owner>("/customers?status=all&page_size=100"),
  ]);
  return (
    <OperationsList
      title="Orçamentos"
      href="/orcamentos"
      create={{ label: "Novo orçamento", href: "/orcamentos/novo" }}
      query={query}
      result={result}
      customers={customers}
      statuses={quoteLabels}
      render={(row) => ({
        label: `ORC-${row.number} · Versão ${row.version}`,
        description: `${customers.find((c) => c.id === row.customer_id)?.name ?? ""} · ${currency.format(row.total)}`,
        status: quoteLabels[row.status],
      })}
    />
  );
}
