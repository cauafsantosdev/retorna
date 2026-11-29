"use client";

import { Button } from "@/components/ui/button";

export default function WorkspaceError() {
  return (
    <section className="grid justify-items-start gap-4 p-6">
      <h1 className="text-2xl font-semibold">
        Falha ao carregar a área da empresa
      </h1>
      <Button onClick={() => window.location.reload()}>Tentar novamente</Button>
    </section>
  );
}
