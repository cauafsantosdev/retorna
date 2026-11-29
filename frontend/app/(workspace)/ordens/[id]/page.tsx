import { OrderPanel } from "@/components/orders/orders";
import { type Order } from "@/lib/operations";
import { operation } from "@/lib/operations.server";
import { requireSession } from "@/lib/session.server";
export default async function Page({ params }: PageProps<"/ordens/[id]">) {
  const session = await requireSession();
  const order = await operation<Order>("/orders", (await params).id);
  return (
    <OrderPanel
      initial={order}
      csrf={session.csrf_token}
      permissions={session.permissions}
    />
  );
}
