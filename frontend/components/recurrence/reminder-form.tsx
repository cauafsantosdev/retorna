"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { Field, fieldProps } from "@/components/ui/field";
import { input, panel, Submit, textarea } from "@/components/orders/shared";
import { mutate } from "@/lib/api";
import { reportError } from "@/lib/form-errors";
import { equipmentLabel, type Order } from "@/lib/operations";
import type { Reminder } from "@/lib/recurrence";
import type { CatalogItem, Equipment } from "@/lib/registry";

const schema = z.object({
  equipment_id: z.uuid("Selecione um cliente e equipamento."),
  service_id: z.uuid("Selecione um serviço."),
  due_date: z.iso
    .date("Informe a data da próxima manutenção.")
    .refine(
      (date) => date >= "1900-01-01" && date <= "9998-12-31",
      "Informe uma data válida.",
    ),
  interval_days: z
    .string()
    .refine(
      (value) =>
        value === "" ||
        (/^\d{1,4}$/.test(value) &&
          Number(value) >= 1 &&
          Number(value) <= 3650),
      "Informe um intervalo de 1 a 3650 dias.",
    ),
  estimated_amount: z
    .string()
    .trim()
    .refine(
      (value) => value === "" || /^[0-9]{1,10}([,.][0-9]{1,2})?$/.test(value),
      "Informe um valor com até duas casas decimais.",
    ),
  note: z.string().trim().max(2000, "Use até 2000 caracteres."),
});

export function ReminderForm({
  csrf,
  equipment,
  services,
  source,
}: {
  csrf: string;
  equipment: Equipment[];
  services: CatalogItem[];
  source?: Order;
}) {
  const router = useRouter();
  const {
    register,
    handleSubmit,
    setError,
    formState: { errors, isSubmitting },
  } = useForm({
    resolver: zodResolver(schema),
    defaultValues: {
      equipment_id: source?.equipment_id ?? "",
      service_id:
        services.find(({ id }) => id === source?.service_id)?.id ?? "",
      due_date: "",
      interval_days: "",
      estimated_amount: "",
      note: "",
    },
  });

  const submit = handleSubmit(async (values) => {
    const { equipment_id, interval_days, estimated_amount, ...fields } = values;
    try {
      const created = await mutate<Reminder>(
        source ? `/orders/${source.id}/recurrence` : "/recurrence",
        "POST",
        {
          ...fields,
          interval_days: interval_days ? Number(interval_days) : null,
          estimated_amount: estimated_amount.replace(",", ".") || null,
          ...(!source && {
            equipment_id,
            customer_id: equipment.find(({ id }) => id === equipment_id)
              ?.customer.id,
          }),
        },
        csrf,
      );
      router.push(`/recorrencia/${created.id}?agendado=1`);
    } catch (error) {
      reportError(error, setError, [
        "equipment_id",
        "service_id",
        "due_date",
        "interval_days",
        "estimated_amount",
        "note",
      ]);
    }
  });

  return (
    <form className={panel} method="post" onSubmit={submit} noValidate>
      {source ? (
        <>
          <p>
            OS-{source.number} · {source.customer_name} ·{" "}
            {source.equipment_name}
          </p>
          <input type="hidden" {...register("equipment_id")} />
        </>
      ) : (
        <Field
          id="equipment"
          label="Cliente e equipamento"
          error={errors.equipment_id?.message}
        >
          <select
            className={input}
            {...fieldProps("equipment", errors.equipment_id?.message)}
            {...register("equipment_id")}
          >
            <option value="">Selecione</option>
            {equipment.map((item) => (
              <option key={item.id} value={item.id}>
                {equipmentLabel(item)}
              </option>
            ))}
          </select>
        </Field>
      )}
      <Field
        id="service"
        label="Serviço do retorno"
        error={errors.service_id?.message}
      >
        <select
          className={input}
          {...fieldProps("service", errors.service_id?.message)}
          {...register("service_id")}
        >
          <option value="">Selecione</option>
          {services.map(({ id, name }) => (
            <option key={id} value={id}>
              {name}
            </option>
          ))}
        </select>
      </Field>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field
          id="due-date"
          label="Data da próxima manutenção"
          error={errors.due_date?.message}
        >
          <input
            className={input}
            type="date"
            {...fieldProps("due-date", errors.due_date?.message)}
            {...register("due_date")}
          />
        </Field>
        <Field
          id="interval"
          label="Intervalo em dias (opcional)"
          error={errors.interval_days?.message}
        >
          <input
            className={input}
            inputMode="numeric"
            {...fieldProps("interval", errors.interval_days?.message)}
            {...register("interval_days")}
          />
        </Field>
      </div>
      <Field
        id="estimate"
        label="Valor estimado em R$ (opcional)"
        error={errors.estimated_amount?.message}
      >
        <input
          className={input}
          inputMode="decimal"
          {...fieldProps("estimate", errors.estimated_amount?.message)}
          {...register("estimated_amount")}
        />
      </Field>
      <Field
        id="reminder-note"
        label="Observação interna (opcional)"
        error={errors.note?.message}
      >
        <textarea
          rows={3}
          className={textarea}
          {...fieldProps("reminder-note", errors.note?.message)}
          {...register("note")}
        />
      </Field>
      <Submit busy={isSubmitting}>Agendar retorno</Submit>
      {errors.root && (
        <p role="alert" className="text-sm text-red-800">
          {errors.root.message}
        </p>
      )}
    </form>
  );
}
