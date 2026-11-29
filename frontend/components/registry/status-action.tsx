"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Archive, RotateCcw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ApiError, mutate } from "@/lib/api";

export function StatusAction({
  path,
  csrf,
  archived,
}: {
  path: string;
  csrf: string;
  archived: boolean;
}) {
  const router = useRouter();
  const [pending, setPending] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const Icon = archived ? RotateCcw : Archive;

  async function save() {
    if (
      !archived &&
      !window.confirm("Arquivar este cadastro? Você pode reativá-lo depois.")
    )
      return;
    setMessage("");
    setError("");
    setPending(true);
    try {
      await mutate(`${path}/status`, "PUT", { archived: !archived }, csrf);
      setMessage(archived ? "Cadastro reativado." : "Cadastro arquivado.");
      router.refresh();
    } catch (failure) {
      if (failure instanceof ApiError && failure.status === 401) {
        window.location.replace("/login");
        return;
      }
      setError(
        failure instanceof ApiError
          ? failure.message
          : "Falha na conexão. Tente novamente.",
      );
    } finally {
      setPending(false);
    }
  }
  return (
    <div className="grid justify-items-start gap-2">
      <Button variant="outline" onClick={save} disabled={pending}>
        <Icon aria-hidden="true" className="size-4" />
        {pending ? "Salvando…" : archived ? "Reativar" : "Arquivar"}
      </Button>
      {message && (
        <p role="status" className="text-sm text-primary">
          {message}
        </p>
      )}
      {error && (
        <p role="alert" className="text-sm text-red-800">
          {error}
        </p>
      )}
    </div>
  );
}
