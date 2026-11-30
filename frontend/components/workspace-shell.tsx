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
  Users,
  X,
} from "lucide-react";
import { type ReactNode, useEffect, useRef, useState } from "react";
import { Brand } from "@/components/brand";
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
        .map(({ href, title, icon: Icon }) => {
          const current = pathname === href;
          const inSection =
            href !== "/configuracoes" && pathname.startsWith(href + "/");
          return (
            <a
              href={href}
              key={href}
              aria-current={current ? "page" : undefined}
              className={cn(
                "flex min-h-11 items-center gap-3 rounded-lg px-3 text-[0.9375rem] font-medium outline-offset-2 focus-visible:outline-2 focus-visible:outline-ring",
                current || inSection
                  ? "bg-[#e4f1ed] font-semibold text-primary"
                  : "hover:bg-muted",
              )}
            >
              <Icon aria-hidden="true" className="size-5 shrink-0" />
              {title}
            </a>
          );
        })}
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

  useEffect(() => {
    const desktop = window.matchMedia("(min-width: 64rem)");
    function closeOnDesktop(event: MediaQueryListEvent) {
      if (event.matches) menu.current?.close();
    }
    desktop.addEventListener("change", closeOnDesktop);
    return () => desktop.removeEventListener("change", closeOnDesktop);
  }, []);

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
            className="grid size-11 shrink-0 cursor-pointer place-items-center rounded-lg border border-input outline-offset-2 focus-visible:outline-2 focus-visible:outline-ring lg:hidden"
          >
            <Menu aria-hidden="true" className="size-5" />
          </button>
          <Brand href="/dashboard" />
        </div>
        <div className="flex items-center gap-5">
          <p className="hidden text-sm font-medium text-muted-foreground sm:block">
            {roles[session.role]}
          </p>
          <Button
            variant="outline"
            onClick={logout}
            disabled={busy}
            className="my-2 shrink-0"
          >
            <LogOut aria-hidden="true" className="size-4" />
            {busy ? "Saindo…" : "Sair"}
          </Button>
        </div>
      </header>
      {error && (
        <p
          role="alert"
          className="border-b border-border bg-card px-4 py-3 text-sm text-red-800 sm:px-8"
        >
          {error}
        </p>
      )}
      <div className="mx-auto grid max-w-[1440px] lg:min-h-[calc(100svh-4rem)] lg:grid-cols-[16rem_minmax(0,1fr)]">
        <aside className="hidden border-r border-border bg-card px-4 py-5 lg:block">
          <div className="mb-4 border-b border-border px-3 pb-4">
            <p className="font-semibold [overflow-wrap:anywhere]">
              {session.company_name}
            </p>
            <p className="mt-1 text-sm text-muted-foreground">
              Protótipo demonstrativo
            </p>
          </div>
          <Navigation session={session} />
        </aside>
        <main
          id="conteudo"
          tabIndex={-1}
          className="min-w-0 px-4 py-6 outline-ring [overflow-wrap:anywhere] sm:px-8 lg:px-10 lg:py-10"
        >
          {children}
        </main>
      </div>
      <dialog
        ref={menu}
        aria-label="Menu da empresa"
        className="fixed inset-y-0 left-0 m-0 h-dvh max-h-none w-80 max-w-[90vw] overflow-y-auto overscroll-contain bg-card p-4 text-foreground shadow-lg backdrop:bg-slate-950/50"
      >
        <div className="mb-4 flex items-start justify-between gap-2 border-b border-border pb-4">
          <div className="min-w-0 pt-1 [overflow-wrap:anywhere]">
            <p className="font-semibold">{session.company_name}</p>
            <p className="text-sm text-muted-foreground">
              {roles[session.role]}
            </p>
          </div>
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
        <p className="mt-4 px-3 text-sm text-muted-foreground">
          Protótipo demonstrativo
        </p>
      </dialog>
    </div>
  );
}
