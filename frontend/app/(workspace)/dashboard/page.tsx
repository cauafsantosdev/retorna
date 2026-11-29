import { ShieldCheck } from "lucide-react";
import { ApiError } from "@/lib/api";
import { DashboardFilter } from "@/components/recurrence/dashboard-filter";
import { DashboardMetrics } from "@/components/recurrence/dashboard";
import type { DashboardData } from "@/lib/recurrence";
import { roles } from "@/lib/auth";
import { requireSession, serverRead } from "@/lib/session.server";

export default async function Dashboard({
  searchParams,
}: PageProps<"/dashboard">) {
  const session = await requireSession();
  const params = await searchParams;
  const period =
    typeof params.period === "string" &&
    ["30", "90", "custom"].includes(params.period)
      ? params.period
      : "month";
  const query = new URLSearchParams({ period });
  const datePattern = /^\d{4}-\d{2}-\d{2}$/;
  for (const key of ["start", "end"]) {
    const value = params[key];
    if (
      period === "custom" &&
      typeof value === "string" &&
      datePattern.test(value)
    )
      query.set(key, value);
  }
  let metrics: DashboardData | undefined;
  let error: string | undefined;
  if (session.permissions.includes("dashboard:read")) {
    try {
      metrics = await serverRead<DashboardData>(`/dashboard?${query}`);
    } catch (failure) {
      if (!(failure instanceof ApiError) || failure.status !== 422)
        throw failure;
      error = "Confira as datas. O período pode ter até 366 dias.";
    }
  }
  return (
    <div className="max-w-6xl">
      <p className="mb-2 text-sm font-medium text-primary">
        Protótipo demonstrativo
      </p>
      <h1 className="text-3xl font-semibold tracking-tight sm:text-4xl">
        Área de trabalho
      </h1>
      {session.permissions.includes("dashboard:read") && (
        <div className="mt-5 grid gap-4">
          <DashboardFilter
            key={query.toString()}
            period={period}
            start={query.get("start") ?? metrics?.start ?? ""}
            end={query.get("end") ?? metrics?.end ?? ""}
            error={error}
          />
          {metrics && <DashboardMetrics data={metrics} />}
        </div>
      )}
      <section
        className="mt-6 max-w-3xl rounded-2xl border border-border bg-card p-5 shadow-sm sm:p-8"
        aria-label="Sua conta"
      >
        <ShieldCheck
          aria-hidden="true"
          className="mb-4 size-10 rounded-lg bg-primary/10 p-2 text-primary"
        />
        <h2 className="text-xl font-semibold break-words">
          Olá, {session.name}
        </h2>
        <dl className="mt-5 grid gap-4 border-t border-border pt-5 sm:grid-cols-2">
          <div>
            <dt className="text-sm text-muted-foreground">Empresa</dt>
            <dd className="font-medium break-words">{session.company_name}</dd>
          </div>
          <div>
            <dt className="text-sm text-muted-foreground">Perfil</dt>
            <dd className="font-medium">{roles[session.role]}</dd>
          </div>
        </dl>
      </section>
    </div>
  );
}
