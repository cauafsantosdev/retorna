import Link from "next/link";
import { type OrderSummary, orderLabels } from "@/lib/operations";
import { type Page } from "@/lib/registry";
import { serverRead } from "@/lib/session.server";
import { ArrowLeft } from "lucide-react";
import { type ReactNode } from "react";
import {
  inlineLink,
  linkClass,
  RecordStatus,
} from "@/components/registry/list";
import { StatusAction } from "@/components/registry/status-action";
import {
  catalogKinds,
  currency,
  dateTime,
  directories,
  recordName,
  type Directory,
  type RegistryRecord,
} from "@/lib/registry";

function Details({ fields }: { fields: [string, ReactNode][] }) {
  return (
    <dl className="grid gap-5 sm:grid-cols-2">
      {fields.map(([label, value]) => (
        <div key={label} className="min-w-0">
          <dt className="text-sm text-muted-foreground">{label}</dt>
          <dd className="mt-1 break-words whitespace-pre-wrap">
            {value || "—"}
          </dd>
        </div>
      ))}
    </dl>
  );
}

async function ServiceHistory({ filter }: { filter: string }) {
  const result = await serverRead<Page<OrderSummary>>(`/orders?${filter}`);
  return (
    <section className="mt-5 grid gap-2 rounded-2xl border border-border bg-card p-5 sm:p-7">
      <h2 className="text-xl font-semibold">Histórico de serviços</h2>
      {result.total === 0 ? (
        <p>Nenhuma ordem de serviço vinculada.</p>
      ) : (
        <>
          <ul>
            {result.items.slice(0, 5).map((o) => (
              <li key={o.id}>
                <Link className={inlineLink} href={`/ordens/${o.id}`}>
                  OS-{o.number} · {o.service_name}
                </Link>{" "}
                · {orderLabels[o.status]}
              </li>
            ))}
          </ul>
          <Link className={inlineLink} href={`/ordens?${filter}`}>
            Ver todas as ordens vinculadas
          </Link>
        </>
      )}
    </section>
  );
}

export function RecordDetail({
  directory,
  record,
  csrf,
  writable,
  saved,
}: {
  directory: Directory;
  record: RegistryRecord;
  csrf: string;
  writable: boolean;
  saved: boolean;
}) {
  const config = directories[directory];
  const archived = Boolean(record.archived_at);
  let fields: [string, ReactNode][];
  if ("customer" in record) {
    fields = [
      [
        "Cliente",
        <Link
          key="owner"
          href={`/clientes/${record.customer.id}`}
          className={inlineLink}
        >
          {record.customer.name}
        </Link>,
      ],
      ["Categoria", record.category],
      ["Marca", record.brand],
      ["Modelo", record.model],
      ["Identificador", record.identifier],
      ["Observações", record.notes],
    ];
  } else if ("kind" in record) {
    fields = [
      ["Tipo", catalogKinds[record.kind]],
      ["Preço unitário", currency.format(Number(record.unit_price))],
      ["Descrição", record.description],
    ];
  } else {
    fields = [
      ["E-mail", record.email],
      ["Telefone", record.phone],
      ["Observações internas", record.notes],
    ];
  }

  return (
    <div className="max-w-4xl">
      <Link
        href={config.href}
        className={`${inlineLink} inline-flex min-h-11 items-center gap-2 text-sm`}
      >
        <ArrowLeft aria-hidden="true" className="size-4" />
        {config.title}
      </Link>
      <div className="mt-2 flex flex-wrap items-start justify-between gap-4">
        <div className="min-w-0">
          <h1 className="mb-2 text-3xl font-semibold tracking-tight break-words sm:text-4xl">
            {recordName(record)}
          </h1>
          <RecordStatus archived={archived} />
        </div>
        {writable && (
          <Link
            className={linkClass}
            href={`${config.href}/${record.id}/editar`}
          >
            Editar
          </Link>
        )}
      </div>
      {saved && (
        <p role="status" className="mt-4 text-sm text-primary">
          Cadastro salvo.
        </p>
      )}
      <section
        className="mt-6 rounded-2xl border border-border bg-card p-5 sm:p-7"
        aria-labelledby="details-title"
      >
        <h2 id="details-title" className="mb-5 text-xl font-semibold">
          Dados do cadastro
        </h2>
        <Details fields={fields} />
        <p className="mt-6 border-t border-border pt-4 text-sm text-muted-foreground">
          Atualizado em {dateTime.format(new Date(record.updated_at))}
        </p>
      </section>
      {directory === "clientes" && (
        <section className="mt-5 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-border bg-card p-5 sm:p-7">
          <h2 className="text-xl font-semibold">Equipamentos vinculados</h2>
          <div className="flex flex-wrap gap-2">
            <Link
              className={linkClass}
              href={`/equipamentos?customer_id=${record.id}&status=all`}
            >
              Ver equipamentos
            </Link>
            {writable && !archived && (
              <Link
                className={linkClass}
                href={`/equipamentos/novo?customer_id=${record.id}`}
              >
                Novo equipamento
              </Link>
            )}
          </div>
        </section>
      )}
      {directory !== "catalogo" && (
        <ServiceHistory
          filter={`${directory === "clientes" ? "customer_id" : "equipment_id"}=${record.id}`}
        />
      )}
      {writable && (
        <div className="mt-5">
          <StatusAction
            path={`${config.api}/${record.id}`}
            csrf={csrf}
            archived={archived}
          />
        </div>
      )}
    </div>
  );
}
