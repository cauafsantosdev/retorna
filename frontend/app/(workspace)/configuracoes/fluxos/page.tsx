import { AccessDenied } from "@/components/access-denied";
import { Workflows } from "@/components/orders/workflows";
import { type Flow } from "@/lib/operations";
import { requireSession, serverRead } from "@/lib/session.server";
export default async function Page() {
  const session = await requireSession();
  if (!session.permissions.includes("workflows:write")) return <AccessDenied />;
  const [active, archived] = await Promise.all([
    serverRead<Flow[]>("/workflows"),
    serverRead<Flow[]>("/workflows?archived=true"),
  ]);
  return (
    <Workflows initial={[...active, ...archived]} csrf={session.csrf_token} />
  );
}
