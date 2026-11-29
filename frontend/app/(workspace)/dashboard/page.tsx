import { ShieldCheck } from "lucide-react";
import { roles } from "@/lib/auth";
import { requireSession } from "@/lib/session.server";

export default async function Dashboard() {
  const session = await requireSession();
  return (
    <div className="max-w-3xl">
      <p className="mb-2 text-sm font-medium text-primary">
        Protótipo demonstrativo
      </p>
      <h1 className="text-3xl font-semibold tracking-tight sm:text-4xl">
        Área de trabalho
      </h1>
      <section
        className="mt-6 rounded-2xl border border-border bg-card p-5 shadow-sm sm:p-8"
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
