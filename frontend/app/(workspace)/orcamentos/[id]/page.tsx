import { QuotePanel } from "@/components/orders/quotes";
import { AccessDenied } from "@/components/access-denied";
import { type QuoteDetail } from "@/lib/operations";
import { options, operation } from "@/lib/operations.server";
import { type Equipment, type CatalogItem } from "@/lib/registry";
import { requireSession, serverRead } from "@/lib/session.server";
export default async function Page({
  params,
  searchParams,
}: PageProps<"/orcamentos/[id]">) {
  const session = await requireSession();
  if (!session.permissions.includes("quotes:manage")) return <AccessDenied />;
  const quote = await operation<QuoteDetail>("/quotes", (await params).id);
  const [equipment, catalog] = await Promise.all([
    serverRead<Equipment>(`/equipment/${quote.equipment_id}`),
    quote.status === "draft"
      ? options<CatalogItem>("/catalog?page_size=100")
      : [],
  ]);
  return (
    <QuotePanel
      quote={quote}
      csrf={session.csrf_token}
      equipment={equipment}
      catalog={catalog}
      saved={(await searchParams).salvo === "1"}
    />
  );
}
