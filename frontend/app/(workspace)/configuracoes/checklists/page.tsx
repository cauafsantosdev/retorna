import { AccessDenied } from "@/components/access-denied";
import { ChecklistTemplates } from "@/components/orders/checklist-templates";
import type { ChecklistTemplate } from "@/lib/operations";
import { options } from "@/lib/operations.server";
import type { CatalogItem } from "@/lib/registry";
import { requireSession, serverRead } from "@/lib/session.server";

export default async function Page() {
  const session = await requireSession();
  if (!session.permissions.includes("checklists:manage"))
    return <AccessDenied />;

  const [active, archived, services, archivedServices] = await Promise.all([
    serverRead<ChecklistTemplate[]>("/checklist-templates"),
    serverRead<ChecklistTemplate[]>("/checklist-templates?archived=true"),
    options<CatalogItem>("/catalog?kind=service&page_size=100"),
    options<CatalogItem>("/catalog?kind=service&status=archived&page_size=100"),
  ]);
  return (
    <ChecklistTemplates
      initial={[...active, ...archived]}
      services={[...services, ...archivedServices]}
      csrf={session.csrf_token}
    />
  );
}
