"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { useForm, useFieldArray } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { linkClass } from "@/components/registry/list";
import {
  type Quote,
  type QuoteDetail,
  equipmentLabel,
  quoteLabels,
} from "@/lib/operations";
import {
  type CatalogItem,
  type Equipment,
  currency,
  dateTime,
  catalogKinds,
} from "@/lib/registry";
import {
  heading,
  input,
  Label,
  panel,
  Submit,
  title,
  useMutation,
} from "./shared";

const schema = z.object({
  equipment_id: z.string().min(1, "Escolha um equipamento."),
  valid_until: z.string(),
  items: z
    .array(
      z.object({
        catalog_id: z.string().min(1, "Escolha um item do catálogo."),
        description: z.string().trim().min(1, "Informe a descrição.").max(2000),
        quantity: z
          .string()
          .regex(/^\d{1,7}([.,]\d{1,3})?$/, "Use até três casas decimais.")
          .refine(
            (v) => Number(v.replace(",", ".")) > 0,
            "Informe uma quantidade positiva.",
          ),
        unit_price: z
          .string()
          .regex(
            /^\d{1,10}([.,]\d{1,2})?$/,
            "Informe o valor com até duas casas decimais.",
          ),
      }),
    )
    .min(1),
});
const emptyLine = {
  catalog_id: "",
  description: "",
  quantity: "1",
  unit_price: "",
};
type Inputs = z.infer<typeof schema>;

export function QuoteEditor({
  csrf,
  equipment,
  catalog,
  quote,
}: {
  csrf: string;
  equipment: Equipment[];
  catalog: CatalogItem[];
  quote?: Quote;
}) {
  const {
    register,
    control,
    setValue,
    handleSubmit,
    formState: { errors },
  } = useForm<Inputs>({
    resolver: zodResolver(schema),
    defaultValues: {
      equipment_id: quote?.equipment_id ?? "",
      valid_until: quote?.valid_until ?? "",
      items: quote?.items.map(
        ({ catalog_id, description, quantity, unit_price }) => ({
          catalog_id,
          description,
          quantity,
          unit_price,
        }),
      ) ?? [{ ...emptyLine }],
    },
  });
  const { fields, append, remove } = useFieldArray({ control, name: "items" });
  const mutation = useMutation(csrf);
  const router = useRouter();
  function save(data: Inputs) {
    const customer_id = equipment.find((e) => e.id === data.equipment_id)
      ?.customer.id;
    const body = {
      valid_until: data.valid_until || null,
      items: data.items.map((i) => ({
        ...i,
        quantity: i.quantity.replace(",", "."),
        unit_price: i.unit_price.replace(",", "."),
      })),
      ...(!quote && { equipment_id: data.equipment_id, customer_id }),
    };
    void mutation.run<Quote>(
      quote ? `/quotes/${quote.id}` : "/quotes",
      quote ? "PUT" : "POST",
      body,
      (q) => {
        router.push(`/orcamentos/${q.id}?salvo=1`);
        router.refresh();
      },
    );
  }
  return (
    <form
      method="post"
      noValidate
      onSubmit={handleSubmit(save)}
      className={panel}
    >
      <h2 className={heading}>
        {quote ? "Editar rascunho" : "Dados do orçamento"}
      </h2>
      {!quote && (
        <Field
          id="equipment"
          label="Cliente e equipamento"
          error={errors.equipment_id?.message}
        >
          <select
            id="equipment"
            className={input}
            {...register("equipment_id")}
          >
            <option value="">Selecione</option>
            {equipment.map((e) => (
              <option key={e.id} value={e.id}>
                {equipmentLabel(e)}
              </option>
            ))}
          </select>
        </Field>
      )}
      <Label label="Validade (opcional)">
        <input type="date" className={input} {...register("valid_until")} />
      </Label>
      {fields.map((row, i) => {
        const err = errors.items?.[i];
        return (
          <fieldset
            key={row.id}
            className="grid min-w-0 gap-3 rounded-xl border border-border p-4 sm:grid-cols-2"
          >
            <legend className="px-1 font-semibold">Item {i + 1}</legend>
            <Field
              id={`catalog-${i}`}
              label="Item do catálogo"
              error={err?.catalog_id?.message}
            >
              <select
                id={`catalog-${i}`}
                className={input}
                {...register(`items.${i}.catalog_id`, {
                  onChange: (e) => {
                    const selected = catalog.find(
                      (c) => c.id === e.target.value,
                    );
                    setValue(
                      `items.${i}.description`,
                      selected?.description ?? selected?.name ?? "",
                    );
                    setValue(
                      `items.${i}.unit_price`,
                      selected?.unit_price ?? "",
                    );
                  },
                })}
              >
                <option value="">Selecione</option>
                {catalog.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name} · {catalogKinds[c.kind]}
                  </option>
                ))}
                {row.catalog_id &&
                  !catalog.some((c) => c.id === row.catalog_id) && (
                    <option value={row.catalog_id}>
                      {row.description} (arquivado)
                    </option>
                  )}
              </select>
            </Field>
            <Field
              id={`description-${i}`}
              label="Descrição do item"
              error={err?.description?.message}
            >
              <input
                id={`description-${i}`}
                className={input}
                maxLength={2000}
                {...register(`items.${i}.description`)}
              />
            </Field>
            <Field
              id={`quantity-${i}`}
              label="Quantidade"
              error={err?.quantity?.message}
            >
              <input
                id={`quantity-${i}`}
                className={input}
                inputMode="decimal"
                {...register(`items.${i}.quantity`)}
              />
            </Field>
            <Field
              id={`price-${i}`}
              label="Preço unitário (R$)"
              error={err?.unit_price?.message}
            >
              <input
                id={`price-${i}`}
                className={input}
                inputMode="decimal"
                {...register(`items.${i}.unit_price`)}
              />
            </Field>
            <Button
              variant="outline"
              className="justify-self-start"
              disabled={fields.length === 1}
              onClick={() => remove(i)}
            >
              Remover item {i + 1}
            </Button>
          </fieldset>
        );
      })}
      <div className="flex flex-wrap gap-2">
        <Button
          variant="outline"
          disabled={fields.length >= 100}
          onClick={() => append({ ...emptyLine })}
        >
          Adicionar item
        </Button>
        <Submit busy={mutation.busy}>Salvar rascunho</Submit>
      </div>
      {mutation.feedback}
    </form>
  );
}

export function QuotePanel({
  quote,
  csrf,
  catalog,
  equipment,
  saved,
}: {
  quote: QuoteDetail;
  csrf: string;
  catalog: CatalogItem[];
  equipment: Equipment;
  saved: boolean;
}) {
  const [editing, setEditing] = useState(false);
  const [refreshing, startRefresh] = useTransition();
  const mutation = useMutation(csrf);
  const router = useRouter();
  const editable =
    !quote.successor_id && (!quote.order_id || quote.order_status === "open");
  function action(path: string, confirmation: string, body?: object) {
    if (window.confirm(confirmation))
      void mutation.run<Quote>(
        `/quotes/${quote.id}/${path}`,
        "POST",
        body,
        (q) => {
          router.push(`/orcamentos/${q.id}?salvo=1`);
          router.refresh();
        },
      );
  }
  return (
    <div className="max-w-4xl">
      <Link href="/orcamentos" className={linkClass}>
        Orçamentos
      </Link>
      <h1 className={title + " mt-4"}>Orçamento ORC-{quote.number}</h1>
      <p>
        {quoteLabels[quote.status]} · Versão {quote.version}
      </p>
      {saved && (
        <p role="status" className="mt-2 text-primary">
          Orçamento salvo.
        </p>
      )}
      <section className={panel}>
        <h2 className={heading}>{equipmentLabel(equipment)}</h2>
        {quote.valid_until && (
          <p>Válido até {quote.valid_until.split("-").reverse().join("/")}</p>
        )}
        {quote.sent_at && (
          <p>Envio registrado em {dateTime.format(new Date(quote.sent_at))}</p>
        )}
        {quote.decision_at && (
          <p>
            {quote.decision_source === "portal"
              ? "Decisão registrada pelo portal em "
              : "Decisão manual registrada em "}
            {dateTime.format(new Date(quote.decision_at))}
          </p>
        )}
        {quote.status === "sent" && (
          <Button
            variant="outline"
            className="justify-self-start"
            disabled={refreshing}
            onClick={() => startRefresh(() => router.refresh())}
          >
            {refreshing ? "Atualizando…" : "Atualizar situação do orçamento"}
          </Button>
        )}
        <ul className="divide-y divide-border">
          {quote.items.map((item, i) => (
            <li key={i} className="flex flex-wrap justify-between gap-3 py-3">
              <div>
                <strong>{item.description}</strong>
                <p>
                  {catalogKinds[item.kind]} ·{" "}
                  {Number(item.quantity).toLocaleString("pt-BR")} ×{" "}
                  {currency.format(item.unit_price)}
                </p>
              </div>
              <span>{currency.format(item.subtotal)}</span>
            </li>
          ))}
        </ul>
        <p className={heading}>Total {currency.format(quote.total)}</p>
        <div className="flex flex-wrap gap-2">
          {quote.previous_id && (
            <Link
              className={linkClass}
              href={`/orcamentos/${quote.previous_id}`}
            >
              Versão anterior
            </Link>
          )}
          {quote.successor_id && (
            <Link
              className={linkClass}
              href={`/orcamentos/${quote.successor_id}`}
            >
              Ver revisão
            </Link>
          )}
          {quote.order_id ? (
            <Link className={linkClass} href={`/ordens/${quote.order_id}`}>
              Ver OS vinculada
            </Link>
          ) : (
            !quote.successor_id && (
              <Link
                className={linkClass}
                href={`/ordens/nova?orcamento=${quote.id}`}
              >
                Abrir OS com este orçamento
              </Link>
            )
          )}
        </div>
      </section>
      {editable && (quote.status !== "approved" || quote.can_revise) && (
        <section className={panel}>
          <h2 className={heading}>Ações do orçamento</h2>
          <div className="flex flex-wrap gap-2">
            {quote.status === "draft" && (
              <>
                <Button variant="outline" onClick={() => setEditing(!editing)}>
                  {editing ? "Fechar edição" : "Editar rascunho"}
                </Button>
                <Button
                  disabled={mutation.busy}
                  onClick={() =>
                    action(
                      "send",
                      "Registrar o envio desta versão? Os itens e preços serão fixados.",
                    )
                  }
                >
                  Registrar envio
                </Button>
              </>
            )}
            {quote.status === "sent" && (
              <>
                <Button
                  disabled={mutation.busy}
                  onClick={() =>
                    action(
                      "decision",
                      "Registrar aprovação manual desta versão?",
                      { status: "approved" },
                    )
                  }
                >
                  Registrar aprovação
                </Button>
                <Button
                  variant="outline"
                  disabled={mutation.busy}
                  onClick={() =>
                    action(
                      "decision",
                      "Registrar rejeição manual desta versão?",
                      { status: "rejected" },
                    )
                  }
                >
                  Registrar rejeição
                </Button>
              </>
            )}
            {quote.can_revise && (
              <Button
                variant="outline"
                disabled={mutation.busy}
                onClick={() =>
                  action(
                    "revise",
                    quote.order_id
                      ? "Vincular a OS a um novo rascunho? A execução dependerá da aprovação da nova versão."
                      : "Criar nova versão em rascunho?",
                  )
                }
              >
                Criar revisão
              </Button>
            )}
          </div>
          {mutation.feedback}
        </section>
      )}
      {editing && quote.status === "draft" && (
        <QuoteEditor
          csrf={csrf}
          catalog={catalog}
          equipment={[equipment]}
          quote={quote}
        />
      )}
    </div>
  );
}
