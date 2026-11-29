"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { primaryLinkClass } from "@/components/registry/list";
import { Button } from "@/components/ui/button";
import { useMutation } from "@/components/orders/shared";
import type { Reminder } from "@/lib/recurrence";

export function ReminderActions({
  reminder,
  csrf,
}: {
  reminder: Reminder;
  csrf: string;
}) {
  const router = useRouter();
  const mutation = useMutation(csrf);
  return (
    <>
      {reminder.status === "scheduled" && (
        <div className="flex flex-wrap gap-3">
          <Link
            href={`/ordens/nova?retorno=${reminder.id}`}
            className={primaryLinkClass}
          >
            Gerar nova OS
          </Link>
          <Button
            variant="outline"
            disabled={mutation.busy}
            onClick={() => {
              if (
                window.confirm(
                  "Cancelar este retorno e manter o registro no histórico?",
                )
              ) {
                void mutation.run(
                  `/recurrence/${reminder.id}/cancel`,
                  "POST",
                  undefined,
                  () => router.refresh(),
                  "Retorno cancelado.",
                );
              }
            }}
          >
            Cancelar retorno
          </Button>
        </div>
      )}
      {mutation.feedback}
    </>
  );
}
