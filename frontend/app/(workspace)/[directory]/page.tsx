import { AccessDenied } from "@/components/access-denied";
import { DirectoryList } from "@/components/registry/list";
import {
  directories,
  type Customer,
  type Page,
  type RegistryRecord,
} from "@/lib/registry";
import {
  directoryKey,
  listParams,
  readRegistry,
  type SearchParams,
} from "@/lib/registry.server";
import { requireSession } from "@/lib/session.server";

export default async function DirectoryPage({
  params,
  searchParams,
}: {
  params: Promise<{ directory: string }>;
  searchParams: Promise<SearchParams>;
}) {
  const directory = directoryKey((await params).directory);
  const config = directories[directory];
  const session = await requireSession();
  const query = listParams(await searchParams, directory);
  if (!session.permissions.includes(config.read))
    return (
      <AccessDenied message="Seu perfil não pode consultar estes cadastros." />
    );
  const customerId = query.get("customer_id");
  const [result, customer] = await Promise.all([
    readRegistry<Page<RegistryRecord>>(`${config.api}?${query}`),
    customerId ? readRegistry<Customer>(`/customers/${customerId}`) : null,
  ]);
  if (!result)
    return (
      <AccessDenied message="Seu perfil não pode consultar estes cadastros." />
    );
  return (
    <DirectoryList
      directory={directory}
      result={result}
      query={query}
      writable={session.permissions.includes(config.write)}
      customerName={customer?.name}
    />
  );
}
