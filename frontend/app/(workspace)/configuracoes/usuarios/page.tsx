import { AccessDenied } from "@/components/access-denied";
import { UsersPanel } from "@/components/users-panel";
import type { User } from "@/lib/auth";
import { readAdminData, requireSession } from "@/lib/session.server";

export default async function UserSettings() {
  const session = await requireSession();
  const users = await readAdminData<User[]>("/users");
  if (!users) return <AccessDenied />;
  return <UsersPanel users={users} csrf={session.csrf_token} />;
}
