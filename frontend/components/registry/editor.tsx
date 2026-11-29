"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { zodResolver } from "@hookform/resolvers/zod";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { Button } from "@/components/ui/button";
import { Field, fieldProps } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { mutate } from "@/lib/api";
import { reportError } from "@/lib/form-errors";
import {
  catalogKinds,
  directories,
  type Customer,
  type Directory,
  type RegistryRecord,
} from "@/lib/registry";
import {
  controlClass,
  inlineLink,
  linkClass,
} from "@/components/registry/list";

type EditorField = {
  key: string;
  label: string;
  max: number;
  min?: number;
  type?: "email" | "tel" | "textarea" | "kind" | "price";
};

const name = { key: "name", label: "Nome", min: 2, max: 120 };
const notes = {
  key: "notes",
  label: "Observações internas",
  max: 2000,
  type: "textarea",
} as const;
const fieldsByDirectory: Record<Directory, EditorField[]> = {
  clientes: [
    name,
    { key: "email", label: "E-mail", max: 254, type: "email" },
    { key: "phone", label: "Telefone", max: 32, type: "tel" },
    notes,
  ],
  equipamentos: [
    { key: "category", label: "Categoria", min: 1, max: 80 },
    { key: "brand", label: "Marca", min: 1, max: 80 },
    { key: "model", label: "Modelo", min: 1, max: 100 },
    { key: "identifier", label: "Identificador", max: 100 },
    notes,
  ],
  catalogo: [
    name,
    { key: "kind", label: "Tipo", min: 1, max: 8, type: "kind" },
    {
      key: "unit_price",
      label: "Preço unitário (R$)",
      min: 1,
      max: 17,
      type: "price",
    },
    { key: "description", label: "Descrição", max: 2000, type: "textarea" },
  ],
};

function validator(field: EditorField) {
  const text = z
    .string()
    .trim()
    .min(field.min ?? 0, "Preencha este campo.")
    .max(field.max, `Informe até ${field.max} caracteres.`);
  if (field.type === "email")
    return text.refine(
      (value) => !value || z.email().safeParse(value).success,
      "Informe um e-mail válido.",
    );
  if (field.type === "price")
    return text.regex(
      /^[0-9]{1,10}([.,][0-9]{1,6})?$/,
      "Informe um valor positivo ou zero, como 85,50.",
    );
  if (field.type === "kind")
    return text.refine(
      (value) => Object.hasOwn(catalogKinds, value),
      "Selecione um tipo.",
    );
  return text;
}

function initialValue(field: EditorField, record?: RegistryRecord) {
  const value = Object.entries(record ?? {}).find(
    ([key]) => key === field.key,
  )?.[1];
  if (typeof value === "string")
    return field.type === "price" ? value.replace(".", ",") : value;
  return field.type === "kind" ? "service" : "";
}

export function RecordEditor({
  directory,
  record,
  customer,
  csrf,
}: {
  directory: Directory;
  record?: RegistryRecord;
  customer?: Pick<Customer, "id" | "name">;
  csrf: string;
}) {
  const config = directories[directory];
  const router = useRouter();
  const fields = fieldsByDirectory[directory];
  const schema = z.object(
    Object.fromEntries(fields.map((field) => [field.key, validator(field)])),
  );
  const defaults = Object.fromEntries(
    fields.map((field) => [field.key, initialValue(field, record)]),
  );
  const {
    register,
    handleSubmit,
    setError,
    formState: { errors, isSubmitting },
  } = useForm({ resolver: zodResolver(schema), defaultValues: defaults });
  const returnHref = record ? `${config.href}/${record.id}` : config.href;
  const endpoint = record ? `${config.api}/${record.id}` : config.api;

  return (
    <div className="max-w-3xl">
      <Link
        href={returnHref}
        className={`${inlineLink} inline-flex min-h-11 items-center gap-2 text-sm`}
      >
        <ArrowLeft aria-hidden="true" className="size-4" />
        {record ? "Voltar ao cadastro" : config.title}
      </Link>
      <h1 className="mt-2 text-3xl font-semibold tracking-tight sm:text-4xl">
        {record ? "Editar cadastro" : config.create}
      </h1>
      {customer && (
        <p className="mt-3 break-words text-muted-foreground">
          Cliente: <strong>{customer.name}</strong>
        </p>
      )}
      <form
        method="post"
        noValidate
        className="mt-6 grid gap-5 rounded-2xl border border-border bg-card p-5 sm:p-8"
        onSubmit={handleSubmit(async (values) => {
          const payload = Object.fromEntries(
            fields.map(({ key, type }) => [
              key,
              type === "price"
                ? values[key].replace(",", ".")
                : values[key] || null,
            ]),
          );
          if (customer && !record) payload.customer_id = customer.id;
          try {
            const saved = await mutate<RegistryRecord>(
              endpoint,
              record ? "PUT" : "POST",
              payload,
              csrf,
            );
            router.push(`${config.href}/${saved.id}?salvo=1`);
          } catch (error) {
            reportError(
              error,
              setError,
              fields.map(({ key }) => key),
            );
          }
        })}
      >
        <div className="grid gap-5 sm:grid-cols-2">
          {fields.map(({ key, label, min, max, type }) => {
            const error = errors[key]?.message;
            const props = {
              ...fieldProps(key, error),
              ...register(key),
              required: Boolean(min),
            };
            return (
              <div
                key={key}
                className={type === "textarea" ? "sm:col-span-2" : undefined}
              >
                <Field
                  id={key}
                  label={min ? label : `${label} (opcional)`}
                  error={error}
                >
                  {type === "textarea" ? (
                    <textarea
                      rows={4}
                      maxLength={max}
                      className={`${controlClass} h-auto w-full py-2`}
                      {...props}
                    />
                  ) : type === "kind" ? (
                    <select className={`${controlClass} w-full`} {...props}>
                      {Object.entries(catalogKinds).map(([value, title]) => (
                        <option key={value} value={value}>
                          {title}
                        </option>
                      ))}
                    </select>
                  ) : (
                    <Input
                      type={type === "email" || type === "tel" ? type : "text"}
                      inputMode={type === "price" ? "decimal" : undefined}
                      maxLength={max}
                      {...props}
                    />
                  )}
                </Field>
              </div>
            );
          })}
        </div>
        {errors.root?.message && (
          <p role="alert" className="text-sm text-red-800">
            {errors.root.message}
          </p>
        )}
        <div className="flex flex-wrap gap-3">
          <Button type="submit" disabled={isSubmitting}>
            {isSubmitting ? "Salvando…" : "Salvar cadastro"}
          </Button>
          <Link href={returnHref} className={linkClass}>
            Cancelar
          </Link>
        </div>
      </form>
    </div>
  );
}
