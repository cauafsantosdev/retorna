"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { RefreshCw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ApiError, readResponse } from "@/lib/api";
import type { PortalQuote } from "@/lib/portal";

export function RefreshPortal() {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  return (
    <Button
      variant="outline"
      disabled={pending}
      onClick={() => startTransition(() => router.refresh())}
    >
      <RefreshCw aria-hidden="true" className="size-5 shrink-0" />
      {pending ? "Atualizando…" : "Atualizar acompanhamento"}
    </Button>
  );
}

export function DecideQuote({
  token,
  quote,
}: {
  token: string;
  quote: PortalQuote;
}) {
  const router = useRouter();
  const [saving, setSaving] = useState(false);
  const [pending, startTransition] = useTransition();
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  async function decide(status: "approved" | "rejected") {
    const verb = status === "approved" ? "aprovar" : "rejeitar";
    if (
      !window.confirm(
        `Confirma ${verb} o orçamento ORC-${quote.number}, versão ${quote.version}?`,
      )
    ) {
      return;
    }
    setSaving(true);
    setError("");
    try {
      const response = await fetch("/api/v1/portal/decision", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${token}`,
          "Content-Type": "application/json",
        },
        credentials: "omit",
        cache: "no-store",
        referrerPolicy: "no-referrer",
        redirect: "error",
        body: JSON.stringify({
          number: quote.number,
          version: quote.version,
          status,
        }),
      });
      await readResponse<PortalQuote>(response);
      setMessage("Decisão registrada.");
      startTransition(() => router.refresh());
    } catch (e) {
      setError(
        e instanceof ApiError
          ? e.message
          : "Falha na conexão. Tente novamente.",
      );
    } finally {
      setSaving(false);
    }
  }

  return (
    <>
      {quote.can_decide && (
        <div className="grid gap-2 min-[420px]:flex min-[420px]:flex-wrap">
          <Button
            disabled={saving || pending || !!message}
            onClick={() => void decide("approved")}
          >
            Aprovar versão {quote.version}
          </Button>
          <Button
            variant="outline"
            disabled={saving || pending || !!message}
            onClick={() => void decide("rejected")}
          >
            Rejeitar versão {quote.version}
          </Button>
        </div>
      )}
      {(saving || pending || message) && (
        <p role="status">
          {saving || pending ? "Registrando decisão…" : message}
        </p>
      )}
      {error && (
        <p role="alert" className="text-sm text-red-800">
          {error}
        </p>
      )}
    </>
  );
}
