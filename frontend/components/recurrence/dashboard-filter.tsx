"use client";

import { useState } from "react";
import { controlClass } from "@/components/registry/list";
import { Button } from "@/components/ui/button";

export function DashboardFilter({
  period,
  start,
  end,
  error,
}: {
  period: string;
  start: string;
  end: string;
  error?: string;
}) {
  const [selected, setSelected] = useState(period);
  return (
    <form
      action="/dashboard"
      method="get"
      className="grid items-end gap-3 rounded-xl border border-border bg-card p-4 sm:grid-cols-2 xl:grid-cols-[minmax(10rem,1fr)_repeat(2,minmax(9rem,1fr))_auto]"
    >
      <label className="grid gap-1.5 text-sm font-medium">
        Período dos indicadores
        <select
          name="period"
          className={controlClass}
          value={selected}
          onChange={(event) => setSelected(event.target.value)}
        >
          <option value="month">Mês atual</option>
          <option value="30">Últimos 30 dias</option>
          <option value="90">Últimos 90 dias</option>
          <option value="custom">Personalizado</option>
        </select>
      </label>
      {selected === "custom" && (
        <>
          <label className="grid gap-1.5 text-sm font-medium">
            Data inicial
            <input
              className={controlClass}
              name="start"
              type="date"
              defaultValue={start}
              required
              min="1900-01-01"
              max="9998-12-31"
              aria-invalid={Boolean(error)}
              aria-describedby={error ? "period-error" : undefined}
            />
          </label>
          <label className="grid gap-1.5 text-sm font-medium">
            Data final
            <input
              className={controlClass}
              name="end"
              type="date"
              defaultValue={end}
              required
              min="1900-01-01"
              max="9998-12-31"
              aria-invalid={Boolean(error)}
              aria-describedby={error ? "period-error" : undefined}
            />
          </label>
        </>
      )}
      <Button type="submit" className="justify-self-start">
        Aplicar período
      </Button>
      {error && (
        <p
          id="period-error"
          role="alert"
          className="text-sm text-red-800 sm:col-span-full"
        >
          {error}
        </p>
      )}
    </form>
  );
}
