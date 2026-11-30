import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import {
  ArrowDown,
  ArrowRight,
  CalendarClock,
  ClipboardCheck,
  ClipboardList,
  FileCheck2,
  PackageCheck,
} from "lucide-react";
import { Brand } from "@/components/brand";
import workshop from "./bancada.webp";

export const metadata: Metadata = {
  title: "Retorna · Gestão de serviços e manutenções recorrentes",
};

const steps = [
  {
    title: "Registre o atendimento",
    description: "Reúna cliente, equipamento e histórico em um só lugar.",
    icon: ClipboardList,
  },
  {
    title: "Envie o orçamento",
    description: "O cliente acompanha a OS e decide pelo portal.",
    icon: FileCheck2,
  },
  {
    title: "Execute o serviço",
    description: "Adapte as etapas e registre checklists e evidências.",
    icon: ClipboardCheck,
  },
  {
    title: "Conclua a entrega",
    description: "Compartilhe atualizações e instruções de retirada.",
    icon: PackageCheck,
  },
  {
    title: "Planeje o retorno",
    description: "Agende a próxima manutenção e acompanhe os indicadores.",
    icon: CalendarClock,
  },
];

const plans = [
  { name: "Starter", price: "R$ 79", unit: "/mês" },
  { name: "Pro", price: "R$ 149", unit: "/mês" },
  { name: "Enterprise", price: "Sob consulta", unit: "" },
];

const container = "mx-auto w-full max-w-7xl px-5 sm:px-8 xl:px-12";
const focus =
  "rounded-lg outline-offset-4 focus-visible:outline-2 focus-visible:outline-ring";
const demoLink =
  focus +
  " inline-flex min-h-12 items-center justify-center gap-3 bg-primary px-5 py-2.5 font-semibold text-white hover:bg-[#07534c]";

export default function Home() {
  return (
    <>
      <a
        href="#conteudo"
        className="sr-only focus:not-sr-only focus:absolute focus:z-10 focus:bg-card focus:p-3"
      >
        Ir ao conteúdo
      </a>
      <header className="border-b border-border bg-card">
        <div
          className={
            container + " flex min-h-18 items-center justify-between gap-4"
          }
        >
          <Brand />
          <nav
            aria-label="Navegação do site"
            className="flex items-center gap-5 sm:gap-8"
          >
            <a
              href="#como-funciona"
              className={
                focus +
                " hidden min-h-11 items-center font-medium hover:text-primary sm:inline-flex"
              }
            >
              Como funciona
            </a>
            <a
              href="#planos"
              className={
                focus +
                " inline-flex min-h-11 items-center font-medium hover:text-primary"
              }
            >
              Planos
            </a>
            <Link
              href="/login"
              className={
                focus +
                " inline-flex min-h-11 items-center border border-input px-3 font-semibold hover:bg-muted sm:px-4"
              }
            >
              Entrar
            </Link>
          </nav>
        </div>
      </header>
      <main id="conteudo" tabIndex={-1}>
        <section className="bg-[#eaf3ef]">
          <div
            className={
              container +
              " grid items-center gap-8 py-10 sm:gap-10 sm:py-14 lg:grid-cols-2 lg:gap-12 lg:py-16"
            }
          >
            <div>
              <p className="mb-4 text-sm font-semibold text-primary">
                Protótipo demonstrativo
              </p>
              <h1 className="max-w-2xl text-[clamp(2.5rem,6vw,4.5rem)] leading-[1.05] font-semibold tracking-[-0.055em]">
                Do serviço de hoje{" "}
                <span className="text-primary">à próxima manutenção.</span>
              </h1>
              <p className="mt-5 max-w-lg text-lg leading-relaxed text-muted-foreground sm:text-xl">
                Gerencie orçamentos, ordens de serviço e retornos em um só
                lugar. Para oficinas, assistências técnicas e equipes de
                climatização e refrigeração.
              </p>
              <div className="mt-7 flex flex-wrap items-center gap-x-6 gap-y-2">
                <Link href="/login" className={demoLink}>
                  Acessar demonstração
                  <ArrowRight aria-hidden="true" className="size-5 shrink-0" />
                </Link>
                <a
                  href="#como-funciona"
                  className={
                    focus +
                    " inline-flex min-h-12 items-center gap-2 font-semibold text-primary"
                  }
                >
                  Conhecer o fluxo
                  <ArrowDown aria-hidden="true" className="size-4" />
                </a>
              </div>
            </div>
            <Image
              src={workshop}
              alt="Ferramentas e um notebook aberto durante uma manutenção em bancada"
              unoptimized
              preload
              className="aspect-[4/3] h-auto w-full rounded-2xl object-cover sm:aspect-[3/2] lg:aspect-[4/3]"
            />
          </div>
        </section>
        <section
          id="como-funciona"
          aria-labelledby="cycle-heading"
          className="bg-foreground text-white"
        >
          <div className={container + " py-10 sm:py-14"}>
            <h2
              id="cycle-heading"
              className="text-3xl font-semibold tracking-tight sm:text-4xl"
            >
              O ciclo de atendimento
            </h2>
            <ol className="mt-6 grid gap-x-5 gap-y-4 sm:grid-cols-2 lg:grid-cols-5">
              {steps.map(({ title, description, icon: Icon }) => (
                <li
                  key={title}
                  className="grid min-w-0 grid-cols-[auto_1fr] gap-3 border-t border-white/25 pt-4 lg:block lg:pt-5"
                >
                  <Icon
                    aria-hidden="true"
                    className="size-6 text-[#a6dfd1] lg:mb-3"
                  />
                  <div>
                    <h3 className="text-lg font-semibold">{title}</h3>
                    <p className="mt-1 leading-relaxed text-slate-200">
                      {description}
                    </p>
                  </div>
                </li>
              ))}
            </ol>
          </div>
        </section>
        <section
          id="planos"
          aria-labelledby="plans-heading"
          className={container + " py-12 sm:py-16"}
        >
          <h2
            id="plans-heading"
            className="text-3xl font-semibold tracking-tight sm:text-4xl"
          >
            Planos propostos
          </h2>
          <p className="mt-2 text-lg text-muted-foreground">
            Valores da proposta comercial do Retorna.
          </p>
          <div className="mt-6 grid gap-3 sm:grid-cols-3">
            {plans.map(({ name, price, unit }) => (
              <article
                key={name}
                className="min-w-0 rounded-2xl border border-border bg-card p-5 lg:p-7"
              >
                <h3 className="font-semibold text-primary">{name}</h3>
                <p className="mt-3 text-2xl font-semibold tracking-tight lg:text-3xl">
                  {price}{" "}
                  {unit && (
                    <span className="text-base font-medium text-muted-foreground">
                      {unit}
                    </span>
                  )}
                </p>
              </article>
            ))}
          </div>
          <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-border bg-[#eaf3ef] p-5 lg:px-7">
            <h3 className="font-semibold">
              Add-on de automações e integrações
            </h3>
            <p className="font-semibold text-primary">A partir de R$ 49/mês</p>
          </div>
        </section>
      </main>
      <footer className="border-t border-border bg-card">
        <div
          className={
            container +
            " flex flex-wrap items-center justify-between gap-x-4 gap-y-1 py-4"
          }
        >
          <Brand />
          <p className="text-muted-foreground">
            Retorna · Protótipo demonstrativo
          </p>
        </div>
      </footer>
    </>
  );
}
