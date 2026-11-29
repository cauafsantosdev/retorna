"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { Button } from "@/components/ui/button";
import { Field, fieldProps } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { mutate } from "@/lib/api";
import { roles, type Role, type User } from "@/lib/auth";
import { reportError } from "@/lib/form-errors";

const rolesSchema = [
  "admin",
  "attendant",
  "technician",
] as const satisfies readonly Role[];
const selectClass =
  "h-12 w-full rounded-lg border border-input bg-card px-3 text-base outline-offset-2 focus-visible:outline-2 focus-visible:outline-ring";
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
    .pipe(z.email("Informe um e-mail válido.")),
  role: z.enum(rolesSchema, "Selecione o perfil."),
  password: z.union([
    z.literal(""),
    z
      .string()
      .min(12, "Use ao menos 12 caracteres.")
      .max(128, "Informe até 128 caracteres."),
  ]),
  status: z.enum(["active", "inactive"], "Selecione a situação."),
});

export function UserEditor({
  user,
  csrf,
  onSave,
  onCancel,
}: {
  user?: User;
  csrf: string;
  onSave: (message: string) => void;
  onCancel: () => void;
}) {
  const {
    register,
    handleSubmit,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<z.infer<typeof schema>>({
    resolver: zodResolver(schema),
    defaultValues: {
      name: user?.name ?? "",
      email: user?.email ?? "",
      role: user?.role ?? "attendant",
      password: "",
      status: user?.active === false ? "inactive" : "active",
    },
  });

  return (
    <section
      className="mt-5 rounded-2xl border border-border bg-card p-5 shadow-sm sm:p-8"
      aria-labelledby="user-editor-title"
    >
      <h2
        tabIndex={-1}
        id="user-editor-title"
        ref={(node) => node?.focus()}
        className="text-xl font-semibold"
      >
        {user ? "Editar usuário" : "Novo usuário"}
      </h2>
      <form
        method="post"
        noValidate
        className="mt-5 grid gap-5"
        onSubmit={handleSubmit(
          async ({ name, email, role, password, status }) => {
            const active = status === "active";
            if (!user && !password) {
              setError(
                "password",
                { message: "Informe a senha inicial." },
                { shouldFocus: true },
              );
              return;
            }
            if (
              user?.active &&
              !active &&
              !window.confirm("Desativar este usuário e encerrar suas sessões?")
            )
              return;
            try {
              const data = { name, email, role };
              if (user) {
                await mutate(
                  `/users/${user.id}`,
                  "PUT",
                  { ...data, active, password: password || null },
                  csrf,
                );
              } else {
                await mutate("/users", "POST", { ...data, password }, csrf);
              }
              onSave(user ? "Usuário atualizado." : "Usuário cadastrado.");
            } catch (error) {
              reportError(error, setError, [
                "name",
                "email",
                "role",
                "password",
              ]);
            }
          },
        )}
      >
        <div className="grid gap-5 md:grid-cols-2">
          <Field id="user-name" label="Nome" error={errors.name?.message}>
            <Input
              {...fieldProps("user-name", errors.name?.message)}
              {...register("name")}
            />
          </Field>
          <Field id="user-email" label="E-mail" error={errors.email?.message}>
            <Input
              type="email"
              autoComplete="off"
              {...fieldProps("user-email", errors.email?.message)}
              {...register("email")}
            />
          </Field>
          <Field id="user-role" label="Perfil" error={errors.role?.message}>
            <select
              className={selectClass}
              {...fieldProps("user-role", errors.role?.message)}
              {...register("role")}
            >
              {(Object.keys(roles) as Role[]).map((role) => (
                <option key={role} value={role}>
                  {roles[role]}
                </option>
              ))}
            </select>
          </Field>
          {user && (
            <Field
              id="user-status"
              label="Situação"
              error={errors.status?.message}
            >
              <select
                className={selectClass}
                {...fieldProps("user-status", errors.status?.message)}
                {...register("status")}
              >
                <option value="active">Ativo</option>
                <option value="inactive">Desativado</option>
              </select>
            </Field>
          )}
          <Field
            id="user-password"
            label={user ? "Nova senha (opcional)" : "Senha inicial"}
            error={errors.password?.message}
          >
            <Input
              type="password"
              autoComplete="new-password"
              {...fieldProps("user-password", errors.password?.message)}
              {...register("password")}
            />
          </Field>
        </div>
        {errors.root?.message && (
          <p role="alert" className="text-sm text-red-800">
            {errors.root.message}
          </p>
        )}
        <div className="flex flex-wrap gap-3">
          <Button type="submit" disabled={isSubmitting}>
            {isSubmitting ? "Salvando…" : "Salvar usuário"}
          </Button>
          <Button variant="outline" onClick={onCancel} disabled={isSubmitting}>
            Cancelar
          </Button>
        </div>
      </form>
    </section>
  );
}
