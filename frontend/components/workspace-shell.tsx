"use client";

import { usePathname } from "next/navigation";
import {
  Building2,
  ClipboardList,
  ListChecks,
  ReceiptText,
  ListOrdered,
  BookOpen,
  Wrench,
  Contact,
  LayoutDashboard,
  LogOut,
  Menu,
  Bell,
  CalendarDays,
  Repeat2,
  Users,
  X,
} from "lucide-react";
import { type ReactNode, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { ApiError, mutate } from "@/lib/api";
import { roles, type Session } from "@/lib/auth";
import { cn } from "@/lib/utils";

const links = [
  {
    href: "/dashboard",
    title: "Área de trabalho",
    icon: LayoutDashboard,
    permission: "workspace:read",
  },
  {
    href: "/clientes",
    title: "Clientes",
    icon: Contact,
    permission: "customers:read",
  },
  {
    href: "/equipamentos",
    title: "Equipamentos",
    icon: Wrench,
    permission: "equipment:read",
  },
  {
    href: "/catalogo",
    title: "Catálogo",
    icon: BookOpen,
    permission: "catalog:read",
  },
  {
    href: "/orcamentos",
    title: "Orçamentos",
    icon: ReceiptText,
    permission: "quotes:manage",
  },
  {
    href: "/ordens",
    title: "Ordens de serviço",
    icon: ClipboardList,
    permission: "orders:read",
  },
  {
    href: "/recorrencia",
    title: "Agenda de retornos",
    icon: CalendarDays,
    permission: "recurrence:manage",
  },
  {
    href: "/notificacoes",
    title: "Notificações",
    icon: Bell,
    permission: "notifications:manage",
  },
  {
    href: "/configuracoes/fluxos",
    title: "Modelos de fluxo",
    icon: ListOrdered,
    permission: "workflows:write",
  },
  {
    href: "/configuracoes/checklists",
    title: "Modelos de checklist",
    icon: ListChecks,
    permission: "checklists:manage",
  },
  {
    href: "/configuracoes",
    title: "Empresa",
    icon: Building2,
    permission: "company:read",
  },
  {
    href: "/configuracoes/usuarios",
    title: "Usuários",
    icon: Users,
    permission: "users:list",
  },
];

function Navigation({ session }: { session: Session }) {
  const pathname = usePathname();
  return (
    <nav aria-label="Navegação principal" className="grid gap-1">
      {links
        .filter(({ permission }) => session.permissions.includes(permission))
        .map(({ href, title, icon: Icon }) => (
          <a
            href={href}
            key={href}
            aria-current={pathname === href ? "page" : undefined}
            className={cn(
              "flex min-h-11 items-center gap-3 rounded-lg px-3 text-sm font-medium outline-offset-2 focus-visible:outline-2 focus-visible:outline-ring",
              pathname === href
                ? "bg-primary/10 text-primary"
                : "hover:bg-muted",
            )}
          >
            <Icon aria-hidden="true" className="size-5 shrink-0" />
            {title}
          </a>
        ))}
    </nav>
  );
}

export function WorkspaceShell({
  session,
  children,
}: {
  session: Session;
  children: ReactNode;
}) {
  const menu = useRef<HTMLDialogElement>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function logout() {
    setError("");
    setBusy(true);
    try {
      await mutate("/auth/logout", "POST", undefined, session.csrf_token);
      window.location.replace("/login");
    } catch (failure) {
      if (failure instanceof ApiError && failure.status === 401) {
        window.location.replace("/login");
        return;
      }
      setError(
        failure instanceof ApiError
          ? failure.message
          : "Falha na conexão. Tente sair novamente.",
      );
      setBusy(false);
    }
  }

  return (
    <div className="min-h-svh">
      <a
        href="#conteudo"
        className="sr-only focus:not-sr-only focus:absolute focus:z-10 focus:bg-card focus:p-3"
      >
        Ir ao conteúdo
      </a>
      <header className="flex min-h-16 items-center justify-between gap-3 border-b border-border bg-card px-4 sm:px-8">
        <div className="flex min-w-0 items-center gap-3">
          <button
            type="button"
            onClick={() => menu.current?.showModal()}
            aria-haspopup="dialog"
            aria-label="Abrir menu"
            className="grid size-11 shrink-0 cursor-pointer place-items-center rounded-lg border border-border focus-visible:outline-ring lg:hidden"
          >
            <Menu aria-hidden="true" className="size-5" />
          </button>
          <span className="flex items-center gap-2 text-xl font-bold">
            <Repeat2
              aria-hidden="true"
              className="size-8 rounded-lg bg-primary p-1.5 text-white"
            />{" "}
            Retorna
          </span>
        </div>
        <Button
          variant="outline"
          onClick={logout}
          disabled={busy}
          className="my-2 shrink-0"
        >
          <LogOut aria-hidden="true" className="size-4" />{" "}
          {busy ? "Saindo…" : "Sair"}
        </Button>
      </header>
      {error && (
        <p
          role="alert"
          className="border-b border-border bg-card px-4 py-3 text-sm text-red-800 sm:px-8"
        >
          {error}
        </p>
      )}
      <div className="mx-auto grid max-w-[1440px] lg:min-h-[calc(100svh-4rem)] lg:grid-cols-[15rem_minmax(0,1fr)]">
        <aside className="hidden border-r border-border bg-card p-5 lg:block">
          <p className="mb-4 px-3 text-sm font-semibold break-words">
            {session.company_name}
          </p>
          <Navigation session={session} />
        </aside>
        <main
          id="conteudo"
          tabIndex={-1}
          className="min-w-0 px-4 py-8 outline-ring sm:px-8 lg:px-12 lg:py-12"
        >
          {children}
        </main>
      </div>
      <dialog
        ref={menu}
        aria-label="Menu da empresa"
        className="fixed inset-y-0 left-0 m-0 h-full max-h-none w-72 max-w-[90vw] bg-card p-5 text-foreground shadow-lg backdrop:bg-slate-950/40"
      >
        <div className="mb-5 flex items-center justify-between gap-2">
          <p className="min-w-0 text-sm font-semibold break-words">
            {session.company_name}
          </p>
          <Button
            variant="outline"
            className="shrink-0 px-3"
            aria-label="Fechar menu"
            onClick={() => menu.current?.close()}
          >
            <X aria-hidden="true" className="size-5" />
          </Button>
        </div>
        <Navigation session={session} />
      </dialog>
      <footer className="sr-only">
        Protótipo demonstrativo · {roles[session.role]}
      </footer>
    </div>
  );
}
