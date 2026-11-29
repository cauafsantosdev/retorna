"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { Button } from "@/components/ui/button";
import { Field, fieldProps } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { mutate } from "@/lib/api";
import type { Company } from "@/lib/auth";
import { reportError } from "@/lib/form-errors";

const schema = z.object({
  name: z
    .string()
    .trim()
    .min(2, "Informe ao menos 2 caracteres.")
    .max(120, "Informe até 120 caracteres."),
  email: z
    .string()
    .trim()
    .max(254, "Informe até 254 caracteres.")
    .pipe(z.union([z.literal(""), z.email("Informe um e-mail válido.")])),
  phone: z.string().trim().max(32, "Informe até 32 caracteres."),
});

export function CompanyForm({
  company,
  csrf,
}: {
  company: Company;
  csrf: string;
}) {
  const router = useRouter();
  const [saved, setSaved] = useState(false);
  const {
    register,
    handleSubmit,
    setError,
    formState: { errors, isSubmitting },
  } = useForm({
    resolver: zodResolver(schema),
    defaultValues: {
      name: company.name,
      email: company.email ?? "",
      phone: company.phone ?? "",
    },
  });

  return (
    <form
      method="post"
      noValidate
      className="mt-6 grid max-w-2xl gap-5 rounded-2xl border border-border bg-card p-5 shadow-sm sm:p-8"
      onSubmit={handleSubmit(async ({ name, email, phone }) => {
        setSaved(false);
        try {
          await mutate(
            "/company",
            "PUT",
            { name, email: email || null, phone: phone || null },
            csrf,
          );
          setSaved(true);
          router.refresh();
        } catch (error) {
          reportError(error, setError, ["name", "email", "phone"]);
        }
      })}
      onChange={() => setSaved(false)}
    >
      <Field
        id="company-name"
        label="Nome da empresa"
        error={errors.name?.message}
      >
        <Input
          autoComplete="organization"
          {...fieldProps("company-name", errors.name?.message)}
          {...register("name")}
        />
      </Field>
      <Field
        id="company-email"
        label="E-mail de contato (opcional)"
        error={errors.email?.message}
      >
        <Input
          type="email"
          {...fieldProps("company-email", errors.email?.message)}
          {...register("email")}
        />
      </Field>
      <Field
        id="company-phone"
        label="Telefone de contato (opcional)"
        error={errors.phone?.message}
      >
        <Input
          type="tel"
          {...fieldProps("company-phone", errors.phone?.message)}
          {...register("phone")}
        />
      </Field>
      {errors.root?.message && (
        <p role="alert" className="text-sm text-red-800">
          {errors.root.message}
        </p>
      )}
      {saved && (
        <p role="status" className="text-sm text-primary">
          Dados da empresa salvos.
        </p>
      )}
      <Button
        type="submit"
        className="justify-self-start"
        disabled={isSubmitting}
      >
        {isSubmitting ? "Salvando…" : "Salvar dados da empresa"}
      </Button>
    </form>
  );
}
