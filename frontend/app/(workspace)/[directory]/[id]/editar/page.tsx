import { notFound } from "next/navigation";
import { AccessDenied } from "@/components/access-denied";
import { RecordEditor } from "@/components/registry/editor";
import { directories, type RegistryRecord } from "@/lib/registry";
import { directoryKey, readRegistry, uuidPattern } from "@/lib/registry.server";
import { requireSession } from "@/lib/session.server";

export default async function EditPage({
  params,
}: {
  params: Promise<{ directory: string; id: string }>;
}) {
  const { directory: segment, id } = await params;
  const directory = directoryKey(segment);
  if (!uuidPattern.test(id)) notFound();
  const config = directories[directory];
  const session = await requireSession();
  if (!session.permissions.includes(config.write))
    return <AccessDenied message="Seu perfil não pode editar este cadastro." />;
  const record = await readRegistry<RegistryRecord>(`${config.api}/${id}`);
  if (!record)
    return <AccessDenied message="Seu perfil não pode editar este cadastro." />;
  return (
    <RecordEditor
      directory={directory}
      record={record}
      customer={"customer" in record ? record.customer : undefined}
      csrf={session.csrf_token}
    />
  );
}
