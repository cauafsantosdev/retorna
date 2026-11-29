import {
  CalendarClock,
  ClipboardList,
  Info,
  LockKeyhole,
  Repeat2,
  Wrench,
} from "lucide-react";
import { Input } from "@/components/ui/input";

const serviceCycle = [
  { label: "Atendimento", icon: ClipboardList },
  { label: "Serviço", icon: Wrench },
  { label: "Retorno", icon: CalendarClock },
];

export default function Login() {
  return (
    <div className="flex min-h-svh flex-col">
      <a
        href="#acesso"
        className="sr-only focus:not-sr-only focus:absolute focus:z-10 focus:bg-card focus:p-3"
      >
        Ir para o acesso da empresa
      </a>
      <header className="border-b border-border bg-card">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-5 py-5 sm:px-9">
          <span className="flex items-center gap-2 text-2xl font-bold tracking-tight">
            <Repeat2
              aria-hidden="true"
              className="size-9 rounded-xl bg-primary p-1.5 text-white"
            />
            Retorna
          </span>
          <span className="text-right text-sm text-muted-foreground">
            Protótipo demonstrativo
          </span>
        </div>
      </header>
      <main className="mx-auto grid w-full max-w-6xl flex-1 content-center items-center gap-10 px-5 py-12 sm:px-9 lg:grid-cols-[1.15fr_1fr] lg:gap-20 lg:py-20">
        <section aria-labelledby="intro">
          <h1
            id="intro"
            className="max-w-xl text-4xl leading-[1.08] font-semibold tracking-tight sm:text-5xl lg:text-6xl"
          >
            Gestão de serviços e{" "}
            <span className="text-primary">manutenções recorrentes.</span>
          </h1>
          <p className="mt-5 max-w-md text-lg leading-relaxed text-muted-foreground">
            Do primeiro atendimento à próxima manutenção do equipamento.
          </p>
          <ol
            aria-label="Ciclo do serviço"
            className="relative mt-8 flex max-w-sm justify-between before:absolute before:inset-x-9 before:top-5 before:border-t before:border-dashed before:border-primary/45"
          >
            {serviceCycle.map(({ label, icon: Icon }) => (
              <li
                key={label}
                className="relative flex flex-col items-center gap-2 text-sm font-medium"
              >
                <Icon
                  aria-hidden="true"
                  className="size-10 rounded-full border border-border bg-card p-2.5 text-primary"
                />
                {label}
              </li>
            ))}
          </ol>
        </section>
        <section
          id="acesso"
          tabIndex={-1}
          aria-labelledby="access-title"
          aria-describedby="access-status"
          className="rounded-2xl border border-border bg-card p-6 shadow-sm outline-ring sm:p-10"
        >
          <LockKeyhole
            aria-hidden="true"
            className="mb-5 size-11 rounded-xl bg-[#e4f2ee] p-2.5 text-primary"
          />
          <h2
            id="access-title"
            className="text-3xl font-semibold tracking-tight"
          >
            Acesso da empresa
          </h2>
          <fieldset
            disabled
            aria-labelledby="access-title"
            className="mt-7 grid gap-4"
          >
            <div className="grid gap-1.5">
              <label htmlFor="email" className="text-sm font-medium">
                E-mail
              </label>
              <Input type="email" id="email" autoComplete="off" />
            </div>
            <div className="grid gap-1.5">
              <label htmlFor="password" className="text-sm font-medium">
                Senha
              </label>
              <Input type="password" id="password" autoComplete="off" />
            </div>
          </fieldset>
          <p
            id="access-status"
            className="mt-6 flex items-start gap-2.5 border-t border-border pt-5 text-sm leading-relaxed text-muted-foreground"
          >
            <Info
              aria-hidden="true"
              className="mt-0.5 size-4 shrink-0 text-primary"
            />
            O login estará disponível na próxima etapa do protótipo.
          </p>
        </section>
      </main>
    </div>
  );
}
