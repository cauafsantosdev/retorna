import Link from "next/link";
import { notFound } from "next/navigation";
import { AccessDenied } from "@/components/access-denied";
import { CustomerPicker } from "@/components/registry/customer-picker";
import { RecordEditor } from "@/components/registry/editor";
import { linkClass } from "@/components/registry/list";
import { directories, type Customer, type Page } from "@/lib/registry";
import {
  directoryKey,
  listParams,
  readRegistry,
  uuidPattern,
  type SearchParams,
} from "@/lib/registry.server";
import { requireSession } from "@/lib/session.server";

export default async function CreatePage({
  params,
  searchParams,
}: {
  params: Promise<{ directory: string }>;
  searchParams: Promise<SearchParams>;
}) {
  const directory = directoryKey((await params).directory);
  const session = await requireSession();
  if (!session.permissions.includes(directories[directory].write)) {
    return <AccessDenied message="Seu perfil não pode criar este cadastro." />;
  }
  if (directory !== "equipamentos")
    return <RecordEditor directory={directory} csrf={session.csrf_token} />;

  const search = await searchParams;
  if (typeof search.customer_id === "string") {
    if (!uuidPattern.test(search.customer_id)) notFound();
    const customer = await readRegistry<Customer>(
      `/customers/${search.customer_id}`,
    );
    if (!customer)
      return (
        <AccessDenied message="Seu perfil não pode consultar este cliente." />
      );
    if (customer.archived_at)
      return (
        <section className="grid justify-items-start gap-4">
          <h1 className="text-2xl font-semibold">Cliente arquivado</h1>
          <p>
            Reative o cliente para vincular um equipamento ou selecione um
            cliente ativo.
          </p>
          <Link href="/equipamentos/novo" className={linkClass}>
            Selecionar cliente
          </Link>
        </section>
      );
    return (
      <RecordEditor
        directory={directory}
        customer={customer}
        csrf={session.csrf_token}
      />
    );
  }
  const query = listParams(search, "clientes");
  query.delete("status");
  const customers = await readRegistry<Page<Customer>>(`/customers?${query}`);
  if (!customers)
    return <AccessDenied message="Seu perfil não pode consultar clientes." />;
  return <CustomerPicker result={customers} query={query} />;
}
