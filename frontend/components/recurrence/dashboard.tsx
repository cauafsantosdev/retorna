import Link from "next/link";
import { linkClass } from "@/components/registry/list";
import { RevenueChart } from "./revenue-chart";
import { orderLabels } from "@/lib/operations";
import { civilDate, type DashboardData } from "@/lib/recurrence";
import { currency } from "@/lib/registry";

const chartPanel =
  "grid min-w-0 content-start gap-3 rounded-xl border border-border bg-card p-5";
const heading = "text-lg font-semibold";
const muted = "text-sm text-muted-foreground";

function Metric({
  label,
  value,
  detail,
}: {
  label: string;
  value: string | number;
  detail: string;
}) {
  return (
    <div className={chartPanel}>
      <dt className="text-sm font-medium">{label}</dt>
      <dd className="text-2xl font-semibold break-words text-primary">
        {value}
      </dd>
      <dd className={muted}>{detail}</dd>
    </div>
  );
}

export function DashboardMetrics({ data }: { data: DashboardData }) {
  const { revenue, forecast } = data;
  return (
    <div className="grid gap-5">
      <p className={muted}>
        Período de {civilDate(data.start)} a {civilDate(data.end)} · Horário de
        São Paulo
      </p>
      <dl className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <Metric
          label="Faturamento gerencial"
          value={currency.format(revenue.amount)}
          detail={`${revenue.finished_count} OS finalizadas no período · ${revenue.unpriced_count} sem valor informado`}
        />
        <Metric
          label="Ticket médio"
          value={
            revenue.average_ticket === null
              ? "Sem valor"
              : currency.format(revenue.average_ticket)
          }
          detail="Média por OS finalizada com valor definido"
        />
        <Metric
          label="OS abertas agora"
          value={data.open_count}
          detail="Considera todas as datas de abertura"
        />
        <Metric
          label="Retornos agendados em 30 dias"
          value={forecast.count}
          detail={`${forecast.overdue_count} ${forecast.overdue_count === 1 ? "retorno vencido" : "retornos vencidos"}`}
        />
      </dl>
      <section className={chartPanel}>
        <h2 className={heading}>Faturamento por mês</h2>
        <p className={muted}>
          Valores das OS finalizadas nas datas selecionadas.
        </p>
        {revenue.finished_count === 0 ? (
          <p className={muted}>Nenhuma OS finalizada no período.</p>
        ) : (
          <RevenueChart months={data.monthly} />
        )}
      </section>
      <div className="grid gap-4 lg:grid-cols-2">
        <section className={chartPanel}>
          <h2 className={heading}>Serviços mais realizados</h2>
          {data.top_services.length ? (
            <ol className="divide-y divide-border">
              {data.top_services.map((service, index) => (
                <li className="grid gap-1 py-2" key={index}>
                  <span className="font-medium break-words">
                    {service.name}
                  </span>
                  <span className={muted}>
                    {service.count} OS · {currency.format(service.amount)}
                  </span>
                </li>
              ))}
            </ol>
          ) : (
            <p className={muted}>Nenhum serviço finalizado no período.</p>
          )}
        </section>
        <section className={chartPanel}>
          <h2 className={heading}>Previsão de retornos</h2>
          <p className={muted}>
            {civilDate(forecast.start)} a {civilDate(forecast.end)}
          </p>
          <p className="text-2xl font-semibold text-primary">
            {currency.format(forecast.estimated_amount)}
          </p>
          <p className={muted}>
            Total estimado de oportunidades · {forecast.unpriced_count} sem
            estimativa.
          </p>
          {!forecast.count && (
            <p className={muted}>
              Nenhum retorno agendado para os próximos 30 dias.
            </p>
          )}
          <Link
            className={`${linkClass} justify-self-start`}
            href="/recorrencia?window=30&status=scheduled"
          >
            Consultar agenda
          </Link>
        </section>
        <section className={chartPanel}>
          <h2 className={heading}>OS abertas por etapa</h2>
          {data.open_stages.length ? (
            <dl className="divide-y divide-border">
              {data.open_stages.map((stage) => (
                <div
                  key={stage.name}
                  className="flex justify-between gap-3 py-2"
                >
                  <dt className="min-w-0 break-words">{stage.name}</dt>
                  <dd className="font-semibold">{stage.count}</dd>
                </div>
              ))}
            </dl>
          ) : (
            <p className={muted}>Nenhuma OS aberta.</p>
          )}
        </section>
        <section className={chartPanel}>
          <h2 className={heading}>OS por situação</h2>
          <p className={muted}>Situação atual das ordens criadas no período.</p>
          <dl className="divide-y divide-border">
            {(["open", "finished", "canceled"] as const).map((status) => (
              <div key={status} className="flex justify-between gap-3 py-2">
                <dt>{orderLabels[status]}</dt>
                <dd className="font-semibold">{data.statuses[status]}</dd>
              </div>
            ))}
          </dl>
        </section>
      </div>
    </div>
  );
}
