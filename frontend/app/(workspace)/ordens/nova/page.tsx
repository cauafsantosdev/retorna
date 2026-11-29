import Link from "next/link";
import { redirect } from "next/navigation";
import { OrderForm } from "@/components/orders/orders";
import { AccessDenied } from "@/components/access-denied";
import { inlineLink } from "@/components/registry/list";
import {
  type ChecklistTemplate,
  type Flow,
  type QuoteSummary,
} from "@/lib/operations";
import { operation, options } from "@/lib/operations.server";
import type { ReminderDetail } from "@/lib/recurrence";
import { type Equipment, type CatalogItem } from "@/lib/registry";
import { requireSession, serverRead } from "@/lib/session.server";
export default async function Page({
  searchParams,
}: PageProps<"/ordens/nova">) {
  const session = await requireSession();
  if (!session.permissions.includes("orders:create")) return <AccessDenied />;
  const params = await searchParams;
  if (params.retorno && !session.permissions.includes("recurrence:manage"))
    return <AccessDenied />;
  const reminder =
    typeof params.retorno === "string"
      ? await operation<ReminderDetail>("/recurrence", params.retorno)
      : undefined;
  if (reminder?.generated_order_id)
    redirect(`/ordens/${reminder.generated_order_id}`);
  if (reminder && reminder.status !== "scheduled") {
    return (
      <div>
        <h1 className="text-3xl font-semibold">Retorno encerrado</h1>
        <Link className={inlineLink} href={`/recorrencia/${reminder.id}`}>
          Consultar histórico do retorno
        </Link>
      </div>
    );
  }
  const [equipment, services, flows, quotes, templates] = await Promise.all([
    reminder ? [] : options<Equipment>("/equipment?page_size=100"),
    reminder ? [] : options<CatalogItem>("/catalog?kind=service&page_size=100"),
    serverRead<Flow[]>("/workflows"),
    options<QuoteSummary>("/quotes?available=true"),
    serverRead<ChecklistTemplate[]>("/checklist-templates"),
  ]);
  const selected = params.orcamento;
  return (
    <div className="max-w-4xl">
      {reminder && (
        <Link className={inlineLink} href={`/recorrencia/${reminder.id}`}>
          Voltar ao retorno
        </Link>
      )}
      <h1 className="text-3xl font-semibold">
        {reminder ? "Nova OS do retorno" : "Nova ordem de serviço"}
      </h1>
      <OrderForm
        csrf={session.csrf_token}
        equipment={equipment}
        services={services}
        flows={flows}
        quotes={quotes}
        templates={templates}
        selected={typeof selected === "string" ? selected : undefined}
        reminder={reminder}
      />
    </div>
  );
}
