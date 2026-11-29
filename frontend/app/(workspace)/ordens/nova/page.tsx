import { OrderForm } from "@/components/orders/orders";
import { AccessDenied } from "@/components/access-denied";
import {
  type ChecklistTemplate,
  type Flow,
  type QuoteSummary,
} from "@/lib/operations";
import { options } from "@/lib/operations.server";
import { type Equipment, type CatalogItem } from "@/lib/registry";
import { requireSession, serverRead } from "@/lib/session.server";
export default async function Page({
  searchParams,
}: PageProps<"/ordens/nova">) {
  const session = await requireSession();
  if (!session.permissions.includes("orders:create")) return <AccessDenied />;
  const [equipment, services, flows, quotes, templates] = await Promise.all([
    options<Equipment>("/equipment?page_size=100"),
    options<CatalogItem>("/catalog?kind=service&page_size=100"),
    serverRead<Flow[]>("/workflows"),
    options<QuoteSummary>("/quotes?available=true"),
    serverRead<ChecklistTemplate[]>("/checklist-templates"),
  ]);
  const selected = (await searchParams).orcamento;
  return (
    <div className="max-w-4xl">
      <h1 className="text-3xl font-semibold">Nova ordem de serviço</h1>
      <OrderForm
        csrf={session.csrf_token}
        equipment={equipment}
        services={services}
        flows={flows}
        quotes={quotes}
        templates={templates}
        selected={typeof selected === "string" ? selected : undefined}
      />
    </div>
  );
}
