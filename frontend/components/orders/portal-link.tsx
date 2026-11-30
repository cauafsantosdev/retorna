"use client";

import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import type { LinkStatus, IssuedLink } from "@/lib/portal";
import { dateTime } from "@/lib/registry";
import { heading, input, panel, useMutation } from "./shared";

function LinkQRCode({ url }: { url: string }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const [error, setError] = useState(false);
  useEffect(() => {
    let active = true;
    void import("qrcode")
      .then(({ toCanvas }) => {
        if (active && canvas.current) {
          return toCanvas(canvas.current, url, { width: 224, margin: 4 });
        }
      })
      .catch(() => {
        if (active) setError(true);
      });
    return () => {
      active = false;
    };
  }, [url]);

  return error ? (
    <p role="alert">
      Não foi possível gerar o QR Code. Use o link de acompanhamento.
    </p>
  ) : (
    <canvas
      ref={canvas}
      role="img"
      aria-label="QR Code do link de acompanhamento"
      className="max-w-full rounded-lg border border-border"
    />
  );
}

export function PortalLink({
  initial,
  orderId,
  csrf,
}: {
  initial: LinkStatus;
  orderId: string;
  csrf: string;
}) {
  const [expiry, setExpiry] = useState(initial.expires_at);
  const [url, setUrl] = useState("");
  const [copyMessage, setCopyMessage] = useState("");
  const inputRef = useRef<HTMLInputElement>(null);
  const mutation = useMutation(csrf);
  const path = `/orders/${orderId}/portal-link`;

  function issue(rotate: boolean) {
    if (
      rotate &&
      !window.confirm(
        "Gerar um novo link? O link e o QR Code anteriores perderão o acesso imediatamente.",
      )
    )
      return;
    void mutation.run<IssuedLink>(
      path,
      "POST",
      { rotate },
      (created) => {
        setExpiry(created.expires_at);
        setUrl(created.url);
        setCopyMessage("");
      },
      "Link de acompanhamento gerado.",
    );
  }

  function revoke() {
    if (
      !window.confirm(
        "Revogar o link? O cliente perderá o acesso até receber um novo link.",
      )
    )
      return;
    void mutation.run<void>(
      path,
      "DELETE",
      undefined,
      () => {
        setExpiry(null);
        setUrl("");
        setCopyMessage("");
      },
      "Link de acompanhamento revogado.",
    );
  }

  async function copy() {
    try {
      await navigator.clipboard.writeText(url);
      setCopyMessage("Link copiado.");
    } catch {
      inputRef.current?.focus();
      inputRef.current?.select();
      setCopyMessage("Copie o link selecionado.");
    }
  }

  return (
    <section className={panel} aria-labelledby="portal-link">
      <h2 className={heading} id="portal-link" tabIndex={-1}>
        Acompanhamento do cliente
      </h2>
      {expiry ? (
        <p>Link ativo até {dateTime.format(new Date(expiry))}.</p>
      ) : (
        <p>Nenhum link ativo para esta ordem de serviço.</p>
      )}
      {expiry && !url && (
        <p className="text-sm text-muted-foreground">
          Para copiar um novo link ou QR Code, rotacione o acesso.
        </p>
      )}
      {url && (
        <div className="grid min-w-0 gap-3">
          <div className="grid min-w-0 gap-2">
            <label className="text-sm font-medium" htmlFor="tracking-url">
              Link de acompanhamento
            </label>
            <input
              ref={inputRef}
              className={input}
              id="tracking-url"
              value={url}
              readOnly
            />
          </div>
          <div>
            <Button variant="outline" onClick={() => void copy()}>
              Copiar link
            </Button>
          </div>
          {copyMessage && (
            <p role="status" className="text-sm text-primary">
              {copyMessage}
            </p>
          )}
          <LinkQRCode url={url} key={url} />
          <p className="text-sm text-muted-foreground">
            Copie o link antes de sair desta tela. Quem tiver o link pode
            acompanhar esta OS e decidir o orçamento pendente.
          </p>
        </div>
      )}
      <div className="flex flex-wrap gap-2">
        <Button onClick={() => issue(!!expiry)} disabled={mutation.busy}>
          {mutation.busy
            ? "Aguarde…"
            : expiry
              ? "Rotacionar link"
              : "Gerar link"}
        </Button>
        {expiry && (
          <Button variant="outline" onClick={revoke} disabled={mutation.busy}>
            Revogar link
          </Button>
        )}
      </div>
      {mutation.feedback}
    </section>
  );
}
