import type { ReactNode } from "react";
import { WorkspaceShell } from "@/components/workspace-shell";
import { requireSession } from "@/lib/session.server";

export default async function WorkspaceLayout({
  children,
}: {
  children: ReactNode;
}) {
  const session = await requireSession();
  return <WorkspaceShell session={session}>{children}</WorkspaceShell>;
}
