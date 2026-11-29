import { OrderPanel } from "@/components/orders/orders";
import type { Gallery } from "@/lib/evidence";
import { type ChecklistTemplate, type Order } from "@/lib/operations";
import { operation } from "@/lib/operations.server";
import type { LinkStatus } from "@/lib/portal";
import type { FiscalRecord, OrderReminders } from "@/lib/recurrence";
import { requireSession, serverRead } from "@/lib/session.server";
export default async function Page({ params }: PageProps<"/ordens/[id]">) {
  const session = await requireSession();
  const order = await operation<Order>("/orders", (await params).id);
  const [gallery, templates, portalLink, reminders, fiscal] = await Promise.all(
    [
      serverRead<Gallery>(`/orders/${order.id}/attachments`),
      order.status === "open" && session.permissions.includes("orders:create")
        ? serverRead<ChecklistTemplate[]>(
            `/checklist-templates?service_id=${order.service_id}`,
          )
        : undefined,
      session.permissions.includes("portal:manage")
        ? serverRead<LinkStatus>(`/orders/${order.id}/portal-link`)
        : undefined,
      session.permissions.includes("recurrence:manage")
        ? serverRead<OrderReminders>(`/orders/${order.id}/recurrence`)
        : undefined,
      order.status === "finished" &&
      session.permissions.includes("fiscal:simulate")
        ? serverRead<FiscalRecord | null>(`/orders/${order.id}/fiscal`)
        : null,
    ],
  );
  return (
    <OrderPanel
      initial={order}
      csrf={session.csrf_token}
      permissions={session.permissions}
      gallery={gallery}
      templates={templates}
      portalLink={portalLink}
      reminders={reminders}
      fiscal={fiscal}
    />
  );
}
