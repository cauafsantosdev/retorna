import { QuoteEditor } from "@/components/orders/quotes";
import { AccessDenied } from "@/components/access-denied";
import { options } from "@/lib/operations.server";
import { type Equipment, type CatalogItem } from "@/lib/registry";
import { requireSession } from "@/lib/session.server";
export default async function Page() {
  const session = await requireSession();
  if (!session.permissions.includes("quotes:manage")) return <AccessDenied />;
  const [equipment, catalog] = await Promise.all([
    options<Equipment>("/equipment?page_size=100"),
    options<CatalogItem>("/catalog?page_size=100"),
  ]);
  return (
    <div className="max-w-4xl">
      <h1 className="text-3xl font-semibold">Novo orçamento</h1>
      <QuoteEditor
        csrf={session.csrf_token}
        equipment={equipment}
        catalog={catalog}
      />
    </div>
  );
}
