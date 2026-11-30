import type { Metadata } from "next";
import Image from "next/image";
import { notFound } from "next/navigation";
import { FileDown, Repeat2 } from "lucide-react";
import { DecideQuote, RefreshPortal } from "@/components/portal/actions";
import { categories } from "@/lib/evidence";
import { orderLabels, quoteLabels } from "@/lib/operations";
import { portalTokenPattern, type PortalOrder } from "@/lib/portal";
import { portalRead } from "@/lib/portal.server";
import { currency, dateTime } from "@/lib/registry";

export const metadata: Metadata = {
  title: "Retorna · Acompanhamento de serviço",
  robots: { index: false, follow: false, noarchive: true },
  referrer: "no-referrer",
};

const panel =
  "grid min-w-0 content-start gap-4 rounded-2xl border border-border bg-card p-5 sm:p-7";
const heading = "text-xl font-semibold tracking-tight";
const time = (value: string) => dateTime.format(new Date(value));

async function readOrder(token: string) {
  try {
    const response = await portalRead("", token);
    if (!response.ok) {
      await response.body?.cancel();
      return response.status;
    }
    return (await response.json()) as PortalOrder;
  } catch {
    return 503;
  }
}

export default async function Page({
  params,
}: PageProps<"/acompanhar/[token]">) {
  const { token } = await params;
  if (!portalTokenPattern.test(token)) notFound();
  const order = await readOrder(token);
  if (order === 404) notFound();
  if (typeof order === "number") {
    return (
      <main className="mx-auto grid max-w-xl gap-4 px-5 py-12">
        <h1 className="text-3xl font-semibold">Acompanhamento de serviço</h1>
        <p role="alert">
          {order === 429
            ? "Muitas solicitações. Aguarde um minuto antes de atualizar."
            : "O acompanhamento está temporariamente indisponível. Tente atualizar."}
        </p>
        <div>
          <RefreshPortal />
        </div>
      </main>
    );
  }

  const quote = order.quote;
  return (
    <div className="[overflow-wrap:anywhere]">
      <header className="bg-foreground text-white">
        <div className="mx-auto max-w-6xl px-4 py-7 sm:px-8 sm:py-8">
          <p className="mb-3 flex items-center gap-2.5 font-semibold text-teal-100">
            <Repeat2
              aria-hidden="true"
              className="size-9 shrink-0 rounded-[0.65rem] bg-primary p-2 text-white"
            />
            {order.company}
          </p>
          <h1 className="mt-2 text-3xl font-semibold tracking-tight sm:text-5xl">
            Acompanhe sua OS
          </h1>
          <p className="mt-3 text-slate-200">
            OS-{order.number} · {order.service}
          </p>
          <p className="text-slate-200">{order.equipment}</p>
        </div>
      </header>
      <main className="mx-auto max-w-6xl px-4 py-6 sm:px-8 sm:py-8">
        <div className="mb-5 flex flex-wrap items-center gap-x-5 gap-y-2">
          <RefreshPortal />
          {quote?.can_decide && (
            <a
              href="#quote"
              className="inline-flex min-h-11 items-center rounded-lg font-semibold text-primary underline underline-offset-4 outline-offset-4 focus-visible:outline-2 focus-visible:outline-ring"
            >
              Ver orçamento
            </a>
          )}
        </div>
        <div className="grid items-start gap-5 lg:grid-cols-2 lg:grid-rows-[auto_1fr]">
          <section className={panel} aria-labelledby="status">
            <h2 id="status" className={heading}>
              Status do atendimento
            </h2>
            <p className="justify-self-start rounded-lg bg-[#e4f1ed] px-3 py-2 text-lg font-semibold text-primary">
              {order.status === "open"
                ? (order.stage ?? "Aguardando atualização")
                : orderLabels[order.status]}
            </p>
            {order.closed_at && <p>Encerrada em {time(order.closed_at)}</p>}
            {order.status === "open" && order.due_at && (
              <p>
                Previsão de conclusão:{" "}
                <time dateTime={order.due_at}>{time(order.due_at)}</time>
              </p>
            )}
            {order.overdue && (
              <p className="font-medium text-amber-800">
                O prazo estimado já passou.
              </p>
            )}
            {order.status === "open" && order.wait_reason && (
              <p className="whitespace-pre-wrap">
                Motivo de espera: {order.wait_reason}
              </p>
            )}
            {order.public_note && (
              <p className="whitespace-pre-wrap">{order.public_note}</p>
            )}
            {order.instructions && (
              <div>
                <h3 className="font-semibold">Retirada ou entrega</h3>
                <p className="mt-1 whitespace-pre-wrap">{order.instructions}</p>
              </div>
            )}
          </section>
          <section
            className={panel + " lg:col-start-2 lg:row-span-2 lg:row-start-1"}
            aria-labelledby="quote"
          >
            <h2 id="quote" tabIndex={-1} className={heading}>
              Orçamento
            </h2>
            {!quote ? (
              <p className="text-muted-foreground">
                Nenhum orçamento disponível para consulta.
              </p>
            ) : (
              <>
                <div>
                  <h3 className="font-semibold">
                    ORC-{quote.number} · Versão {quote.version}
                  </h3>
                  <p className="font-medium text-primary">
                    {quoteLabels[quote.status]}
                  </p>
                  <p>Enviado em {time(quote.sent_at)}</p>
                  {quote.valid_until && (
                    <p>
                      Válido até{" "}
                      <time dateTime={quote.valid_until}>
                        {quote.valid_until.split("-").reverse().join("/")}
                      </time>
                    </p>
                  )}
                  {quote.decision_at && (
                    <p>Decisão registrada em {time(quote.decision_at)}</p>
                  )}
                  {quote.status === "sent" && !quote.can_decide && (
                    <p className="mt-2 text-muted-foreground">
                      {order.status === "open"
                        ? "O prazo para decidir terminou."
                        : "A ordem de serviço foi encerrada."}
                    </p>
                  )}
                </div>
                <ul className="divide-y divide-border border-y border-border">
                  {quote.items.map((item, index) => (
                    <li
                      key={index}
                      className="flex flex-wrap items-start justify-between gap-x-4 gap-y-1 py-3"
                    >
                      <div className="min-w-0">
                        <strong>{item.description}</strong>
                        <p className="text-sm text-muted-foreground">
                          {Number(item.quantity).toLocaleString("pt-BR")} ×{" "}
                          {currency.format(item.unit_price)}
                        </p>
                      </div>
                      <span>{currency.format(item.subtotal)}</span>
                    </li>
                  ))}
                </ul>
                <p className="text-lg font-semibold">
                  Total {currency.format(quote.total)}
                </p>
                <DecideQuote
                  token={token}
                  quote={quote}
                  key={`${quote.number}:${quote.version}`}
                />
              </>
            )}
          </section>
          <section className={panel} aria-labelledby="timeline">
            <h2 id="timeline" className={heading}>
              Histórico de atualizações
            </h2>
            {!order.timeline.length && (
              <p className="text-muted-foreground">
                Nenhuma atualização publicada até agora.
              </p>
            )}
            <ol className="grid gap-4">
              {order.timeline.map((event, index) => (
                <li
                  key={index}
                  className="grid gap-1 border-l-2 border-primary pl-4"
                >
                  <strong>{event.stage}</strong>
                  <time
                    dateTime={event.at}
                    className="text-sm text-muted-foreground"
                  >
                    {time(event.at)}
                  </time>
                  {event.note && (
                    <p className="whitespace-pre-wrap">{event.note}</p>
                  )}
                </li>
              ))}
            </ol>
          </section>
        </div>
        <section className={panel + " mt-5"} aria-labelledby="evidence">
          <h2 id="evidence" className={heading}>
            Evidências compartilhadas
          </h2>
          {!order.evidence.length && (
            <p className="text-muted-foreground">
              Nenhuma evidência compartilhada até agora.
            </p>
          )}
          <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {order.evidence.map((item) => {
              const url = `/acompanhar/${token}/evidencias/${item.reference}/content`;
              const label = item.caption || categories[item.category];
              return (
                <li
                  key={item.reference}
                  className="grid min-w-0 content-start gap-3 rounded-xl border border-border p-3"
                >
                  {item.media_type !== "application/pdf" && (
                    <Image
                      unoptimized
                      src={url}
                      alt={label}
                      width={400}
                      height={256}
                      className="aspect-[25/16] w-full rounded-lg bg-muted object-contain"
                    />
                  )}
                  <div>
                    <p className="font-medium">
                      {item.caption || categories[item.category]}
                    </p>
                    <p className="text-sm text-muted-foreground">
                      {item.caption && `${categories[item.category]} · `}
                      {time(item.created_at)}
                    </p>
                  </div>
                  <a
                    href={url}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex min-h-11 items-center gap-2 self-start justify-self-start rounded-lg border border-input px-4 py-2 text-sm font-semibold outline-offset-2 hover:bg-muted focus-visible:outline-2 focus-visible:outline-ring"
                  >
                    {item.media_type === "application/pdf" ? (
                      <>
                        <FileDown aria-hidden="true" /> Baixar PDF
                      </>
                    ) : (
                      "Abrir foto"
                    )}
                  </a>
                </li>
              );
            })}
          </ul>
        </section>
      </main>
      <footer className="mx-auto max-w-6xl px-4 pb-6 text-sm text-muted-foreground sm:px-8">
        Retorna · Protótipo demonstrativo
      </footer>
    </div>
  );
}
