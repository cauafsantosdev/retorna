import { notFound } from "next/navigation";
import { AccessDenied } from "@/components/access-denied";
import { RecordDetail } from "@/components/registry/detail";
import { directories, type RegistryRecord } from "@/lib/registry";
import {
  directoryKey,
  readRegistry,
  uuidPattern,
  type SearchParams,
} from "@/lib/registry.server";
import { requireSession } from "@/lib/session.server";

export default async function DetailPage({
  params,
  searchParams,
}: {
  params: Promise<{ directory: string; id: string }>;
  searchParams: Promise<SearchParams>;
}) {
  const { directory: segment, id } = await params;
  const directory = directoryKey(segment);
  if (!uuidPattern.test(id)) notFound();
  const config = directories[directory];
  const session = await requireSession();
  const record = await readRegistry<RegistryRecord>(`${config.api}/${id}`);
  if (!record)
    return (
      <AccessDenied message="Seu perfil não pode consultar este cadastro." />
    );
  return (
    <RecordDetail
      directory={directory}
      record={record}
      csrf={session.csrf_token}
      writable={session.permissions.includes(config.write)}
      saved={(await searchParams).salvo === "1"}
    />
  );
}
