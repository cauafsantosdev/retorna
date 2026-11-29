"use client";

import Link from "next/link";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { inlineLink } from "@/components/registry/list";
import {
  heading,
  input,
  Label,
  panel,
  Submit,
  useMutation,
} from "@/components/orders/shared";
import {
  channels,
  fiscalKinds,
  type FiscalRecord,
  type NotificationRecord,
} from "@/lib/recurrence";
import { dateTime } from "@/lib/registry";

export function NotificationSimulation({
  path,
  history,
  csrf,
  kind,
  enabled = true,
}: {
  path: string;
  history: string;
  csrf: string;
  kind: "reminder" | "update";
  enabled?: boolean;
}) {
  const mutation = useMutation(csrf);
  const [last, setLast] = useState<NotificationRecord>();
  return (
    <section className={panel}>
      <h2 className={heading}>
        {kind === "reminder" ? "Lembrete de retorno" : "Atualização ao cliente"}
      </h2>
      <p>Simulação — nenhuma mensagem enviada.</p>
      {enabled && (
        <form
          className="grid gap-3"
          method="post"
          onSubmit={(event) => {
            event.preventDefault();
            const channel = new FormData(event.currentTarget).get("channel");
            void mutation.run<NotificationRecord>(
              path,
              "POST",
              { channel },
              setLast,
              "Mensagem simulada registrada.",
            );
          }}
        >
          <Label label="Canal simulado">
            <select name="channel" className={input}>
              {Object.entries(channels).map(([value, label]) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ))}
            </select>
          </Label>
          <Submit busy={mutation.busy}>
            {kind === "reminder" ? "Simular lembrete" : "Simular atualização"}
          </Submit>
        </form>
      )}
      {mutation.feedback}
      {last && <p className="rounded-lg bg-muted p-3">{last.content}</p>}
      <Link href={history} className={inlineLink}>
        Ver histórico de notificações
      </Link>
    </section>
  );
}

export function FiscalSimulation({
  orderId,
  initial,
  csrf,
}: {
  orderId: string;
  initial: FiscalRecord | null;
  csrf: string;
}) {
  const mutation = useMutation(csrf);
  const [created, setCreated] = useState<FiscalRecord>();
  const record = created ?? initial;
  return (
    <section className={panel}>
      <h2 className={heading}>Emissão fiscal simulada</h2>
      <p>Simulação — nenhum documento fiscal válido emitido.</p>
      {record ? (
        <dl className="grid gap-2 break-words">
          <div>
            <dt className="font-medium">Representação</dt>
            <dd>{fiscalKinds[record.kind]}</dd>
          </div>
          <div>
            <dt className="font-medium">Identificador da simulação</dt>
            <dd>{record.reference}</dd>
          </div>
          <div>
            <dt className="font-medium">Registro</dt>
            <dd>
              {dateTime.format(new Date(record.created_at))} ·{" "}
              {record.actor_name}
            </dd>
          </div>
        </dl>
      ) : (
        <form
          className="grid gap-3"
          method="post"
          onSubmit={(event) => {
            event.preventDefault();
            const kind = new FormData(event.currentTarget).get("kind");
            void mutation.run<FiscalRecord>(
              `/orders/${orderId}/fiscal`,
              "POST",
              { kind },
              setCreated,
              "Simulação fiscal registrada.",
            );
          }}
        >
          <Label label="Tipo de documento simulado">
            <select name="kind" className={input}>
              {Object.entries(fiscalKinds).map(([value, label]) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ))}
            </select>
          </Label>
          <Button
            type="submit"
            className="justify-self-start"
            disabled={mutation.busy}
          >
            {mutation.busy ? "Registrando…" : "Simular emissão"}
          </Button>
        </form>
      )}
      {mutation.feedback}
    </section>
  );
}
