import Link from "next/link";

export function AccessDenied({
  message = "Esta página está disponível para administradores da empresa.",
}: {
  message?: string;
}) {
  return (
    <section className="grid justify-items-start gap-3">
      <h1 className="text-2xl font-semibold">Acesso restrito</h1>
      <p>{message}</p>
      <Link
        href="/dashboard"
        className="inline-flex min-h-11 items-center font-medium text-primary underline underline-offset-4 focus-visible:outline-ring"
      >
        Voltar à área de trabalho
      </Link>
    </section>
  );
}
