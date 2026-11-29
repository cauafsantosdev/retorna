import Link from "next/link";
import { AccessDenied } from "@/components/access-denied";
import { inlineLink } from "@/components/registry/list";
import { ReminderForm } from "@/components/recurrence/reminder-form";
import type { Order } from "@/lib/operations";
import { operation, options } from "@/lib/operations.server";
import type { OrderReminders } from "@/lib/recurrence";
import type { CatalogItem, Equipment } from "@/lib/registry";
import { requireSession, serverRead } from "@/lib/session.server";

export default async function NewReminder({
  searchParams,
}: PageProps<"/recorrencia/nova">) {
  const session = await requireSession();
  if (!session.permissions.includes("recurrence:manage"))
    return <AccessDenied />;
  const sourceId = (await searchParams).origem;
  const source =
    typeof sourceId === "string"
      ? await operation<Order>("/orders", sourceId)
      : undefined;
  const [services, equipment, history] = await Promise.all([
    options<CatalogItem>("/catalog?kind=service&page_size=100"),
    source ? [] : options<Equipment>("/equipment?page_size=100"),
    source
      ? serverRead<OrderReminders>(`/orders/${source.id}/recurrence`)
      : undefined,
  ]);
  return (
    <div className="max-w-3xl">
      <Link
        className={inlineLink}
        href={source ? `/ordens/${source.id}` : "/recorrencia"}
      >
        {source ? `Voltar à OS-${source.number}` : "Agenda de retornos"}
      </Link>
      <h1 className="mt-4 text-3xl font-semibold">Agendar retorno</h1>
      {source && source.status !== "finished" ? (
        <p className="mt-4" role="alert">
          Finalize a OS para agendar a próxima manutenção.
        </p>
      ) : history?.next ? (
        <p className="mt-4">
          Esta OS já tem uma próxima manutenção vinculada.{" "}
          <Link href={`/recorrencia/${history.next.id}`} className={inlineLink}>
            Consultar retorno
          </Link>
        </p>
      ) : !services.length || (!source && !equipment.length) ? (
        <p className="mt-4">
          Cadastre um equipamento e um serviço ativo para agendar.
        </p>
      ) : (
        <ReminderForm
          csrf={session.csrf_token}
          services={services}
          equipment={equipment}
          source={source}
        />
      )}
    </div>
  );
}
