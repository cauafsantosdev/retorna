import { OrderPanel } from "@/components/orders/orders";
import type { Gallery } from "@/lib/evidence";
import { type ChecklistTemplate, type Order } from "@/lib/operations";
import { operation } from "@/lib/operations.server";
import type { LinkStatus } from "@/lib/portal";
import { requireSession, serverRead } from "@/lib/session.server";
export default async function Page({ params }: PageProps<"/ordens/[id]">) {
  const session = await requireSession();
  const order = await operation<Order>("/orders", (await params).id);
  const [gallery, templates, portalLink] = await Promise.all([
    serverRead<Gallery>(`/orders/${order.id}/attachments`),
    order.status === "open" && session.permissions.includes("orders:create")
      ? serverRead<ChecklistTemplate[]>(
          `/checklist-templates?service_id=${order.service_id}`,
        )
      : undefined,
    session.permissions.includes("portal:manage")
      ? serverRead<LinkStatus>(`/orders/${order.id}/portal-link`)
      : undefined,
  ]);
  return (
    <OrderPanel
      initial={order}
      csrf={session.csrf_token}
      permissions={session.permissions}
      gallery={gallery}
      templates={templates}
      portalLink={portalLink}
    />
  );
}
