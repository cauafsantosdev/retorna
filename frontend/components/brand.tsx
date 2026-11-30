import { Repeat2 } from "lucide-react";
import Link from "next/link";

export function Brand({ href = "/" }: { href?: "/" | "/dashboard" }) {
  return (
    <Link
      href={href}
      className="inline-flex min-h-11 shrink-0 items-center gap-2.5 rounded-lg text-2xl font-bold tracking-[-0.04em] outline-offset-4 focus-visible:outline-2 focus-visible:outline-ring"
    >
      <Repeat2
        aria-hidden="true"
        className="size-9 rounded-[0.65rem] bg-primary p-2 text-white"
      />
      Retorna
    </Link>
  );
}
