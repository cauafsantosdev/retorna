"use client";

import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import type { DashboardData } from "@/lib/recurrence";
import { currency } from "@/lib/registry";

const monthLabel = new Intl.DateTimeFormat("pt-BR", {
  month: "short",
  year: "2-digit",
  timeZone: "UTC",
});
const axisValue = new Intl.NumberFormat("pt-BR", {
  notation: "compact",
  maximumFractionDigits: 1,
});

export function RevenueChart({ months }: { months: DashboardData["monthly"] }) {
  const data = months.map(({ month, amount }) => ({
    month: monthLabel.format(new Date(`${month}T00:00:00Z`)),
    amount: Number(amount),
    display: currency.format(amount),
  }));
  return (
    <>
      <div className="h-56 min-w-0" aria-label="Gráfico de faturamento por mês">
        <ResponsiveContainer
          width="100%"
          height="100%"
          minWidth={0}
          initialDimension={{ width: 300, height: 224 }}
        >
          <BarChart
            data={data}
            margin={{ top: 12, right: 12, bottom: 0, left: 0 }}
          >
            <CartesianGrid vertical={false} stroke="var(--border)" />
            <XAxis
              dataKey="month"
              minTickGap={12}
              tick={{ fontSize: 12, fill: "var(--muted-foreground)" }}
            />
            <YAxis
              width={61}
              tickFormatter={(value: number) => `R$ ${axisValue.format(value)}`}
              tick={{ fontSize: 12, fill: "var(--muted-foreground)" }}
              domain={[0, (max: number) => Math.max(1, max)]}
            />
            <Tooltip
              formatter={(_value, _name, item) => [
                item.payload.display,
                "Faturamento",
              ]}
            />
            <Bar
              dataKey="amount"
              name="Faturamento"
              fill="var(--primary)"
              radius={[4, 4, 0, 0]}
              maxBarSize={56}
              isAnimationActive={false}
            />
          </BarChart>
        </ResponsiveContainer>
      </div>
      <details>
        <summary className="cursor-pointer py-2 text-sm font-semibold text-primary">
          Valores por mês
        </summary>
        <dl className="grid gap-2 text-sm sm:grid-cols-2 lg:grid-cols-3">
          {data.map((item) => (
            <div
              key={item.month}
              className="flex flex-wrap justify-between gap-2 rounded-lg bg-muted px-3 py-2"
            >
              <dt>{item.month}</dt>
              <dd className="font-medium">{item.display}</dd>
            </div>
          ))}
        </dl>
      </details>
    </>
  );
}
