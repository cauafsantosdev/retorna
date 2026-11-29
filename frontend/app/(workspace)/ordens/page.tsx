import { OperationsList, filters, type Owner } from "@/components/orders/lists";
import { orderLabels, type OrderSummary } from "@/lib/operations";
import { type Page as Results } from "@/lib/registry";
import { requireSession, serverRead } from "@/lib/session.server";
export default async function Page({ searchParams }: PageProps<"/ordens">) {
  const session = await requireSession();
  const query = filters(await searchParams, orderLabels);
  const [result, customers] = await Promise.all([
    serverRead<Results<OrderSummary>>(`/orders?${query}`),
    serverRead<Owner[]>("/orders/customers"),
  ]);
  return (
    <OperationsList
      title="Ordens de serviço"
      href="/ordens"
      create={
        session.permissions.includes("orders:create")
          ? { label: "Nova OS", href: "/ordens/nova" }
          : undefined
      }
      query={query}
      result={result}
      customers={customers}
      statuses={orderLabels}
      search
      render={(row) => ({
        label: `OS-${row.number} · ${row.service_name}`,
        description: `${row.customer_name} · ${row.equipment_name}`,
        status: orderLabels[row.status],
      })}
    />
  );
}
