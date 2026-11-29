"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { Button } from "@/components/ui/button";
import { Field, fieldProps } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { mutate } from "@/lib/api";
import { reportError } from "@/lib/form-errors";

const schema = z.object({
  email: z
    .string()
    .trim()
    .max(254, "Informe até 254 caracteres.")
    .pipe(z.email("Informe um e-mail válido.")),
  password: z
    .string()
    .min(1, "Informe a senha.")
    .max(128, "Informe até 128 caracteres."),
});

export function LoginForm() {
  const {
    register,
    handleSubmit,
    setError,
    formState: { errors, isSubmitting },
  } = useForm({
    resolver: zodResolver(schema),
    defaultValues: { email: "", password: "" },
  });

  return (
    <form
      className="mt-7 grid gap-4"
      method="post"
      noValidate
      onSubmit={handleSubmit(async (values) => {
        try {
          await mutate("/auth/login", "POST", values);
          window.location.replace("/dashboard");
        } catch (error) {
          reportError(error, setError, ["email", "password"]);
        }
      })}
    >
      <Field id="email" label="E-mail" error={errors.email?.message}>
        <Input
          type="email"
          autoComplete="username"
          {...fieldProps("email", errors.email?.message)}
          {...register("email")}
        />
      </Field>
      <Field id="password" label="Senha" error={errors.password?.message}>
        <Input
          type="password"
          autoComplete="current-password"
          {...fieldProps("password", errors.password?.message)}
          {...register("password")}
        />
      </Field>
      {errors.root?.message && (
        <p role="alert" className="text-sm text-red-800">
          {errors.root.message}
        </p>
      )}
      <Button type="submit" disabled={isSubmitting}>
        {isSubmitting ? "Entrando…" : "Entrar"}
      </Button>
    </form>
  );
}
