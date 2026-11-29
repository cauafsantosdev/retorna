"use client";

import { UserPlus } from "lucide-react";
import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { UserEditor } from "@/components/user-editor";
import { roles, type User } from "@/lib/auth";

export function UsersPanel({ users, csrf }: { users: User[]; csrf: string }) {
  const router = useRouter();
  const [selection, setSelection] = useState<User | "new" | null>(null);
  const [message, setMessage] = useState("");
  const editorTrigger = useRef<HTMLButtonElement>(null);

  function closeEditor() {
    setSelection(null);
    editorTrigger.current?.focus();
  }

  return (
    <div className="max-w-4xl">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-3xl font-semibold tracking-tight sm:text-4xl">
            Usuários
          </h1>
          <p className="mt-2 text-muted-foreground">
            Gerencie os acessos e perfis da sua empresa.
          </p>
        </div>
        <Button
          ref={editorTrigger}
          onClick={() => {
            setSelection("new");
            setMessage("");
          }}
        >
          <UserPlus aria-hidden="true" className="size-4" /> Novo usuário
        </Button>
      </div>
      {selection && (
        <UserEditor
          key={selection === "new" ? "new" : selection.id}
          user={selection === "new" ? undefined : selection}
          csrf={csrf}
          onCancel={closeEditor}
          onSave={(result) => {
            setMessage(result);
            closeEditor();
            router.refresh();
          }}
        />
      )}
      {message && (
        <p role="status" className="mt-4 text-sm font-medium text-primary">
          {message}
        </p>
      )}
      {users.length ? (
        <ul
          className="mt-6 divide-y divide-border rounded-2xl border border-border bg-card shadow-sm"
          aria-label="Usuários da empresa"
        >
          {users.map((user) => (
            <li
              key={user.id}
              className="flex flex-wrap items-center justify-between gap-4 p-4 sm:p-5"
            >
              <div className="min-w-0 flex-1 basis-52">
                <p className="font-semibold break-words">{user.name}</p>
                <p className="text-sm break-all text-muted-foreground">
                  {user.email}
                </p>
                <p className="mt-1 text-sm">
                  {roles[user.role]} ·{" "}
                  <span
                    className={user.active ? "text-primary" : "text-red-800"}
                  >
                    {user.active ? "Ativo" : "Desativado"}
                  </span>
                </p>
              </div>
              <Button
                variant="outline"
                onClick={() => {
                  setSelection(user);
                  setMessage("");
                }}
                aria-label={`Editar ${user.name}`}
              >
                Editar
              </Button>
            </li>
          ))}
        </ul>
      ) : (
        <p className="mt-6 rounded-2xl border border-border bg-card p-5 text-muted-foreground">
          Nenhum usuário cadastrado.
        </p>
      )}
    </div>
  );
}
