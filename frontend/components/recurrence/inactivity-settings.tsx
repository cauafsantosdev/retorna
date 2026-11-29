"use client";

import { useRouter } from "next/navigation";
import { input, Label, Submit, useMutation } from "@/components/orders/shared";

export function InactivitySettings({
  days,
  csrf,
}: {
  days: number;
  csrf: string;
}) {
  const router = useRouter();
  const mutation = useMutation(csrf);
  return (
    <form
      className="mt-4 grid items-end gap-3 sm:grid-cols-[minmax(0,15rem)_auto]"
      method="post"
      onSubmit={(event) => {
        event.preventDefault();
        const days = Number(new FormData(event.currentTarget).get("days"));
        void mutation.run(
          "/recurrence/settings",
          "PUT",
          { inactivity_days: days },
          () => router.refresh(),
          "Critério de inatividade salvo.",
        );
      }}
    >
      <Label label="Limiar de inatividade em dias">
        <input
          name="days"
          type="number"
          min={1}
          max={3650}
          required
          className={input}
          defaultValue={days}
        />
      </Label>
      <Submit busy={mutation.busy}>Salvar limiar</Submit>
      <div className="sm:col-span-2">{mutation.feedback}</div>
    </form>
  );
}
