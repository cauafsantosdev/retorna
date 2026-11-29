"use client";

import {
  useId,
  cloneElement,
  useState,
  type ReactNode,
  type ReactElement,
} from "react";
import { ApiError, mutate } from "@/lib/api";
import { Button } from "@/components/ui/button";
import { controlClass } from "@/components/registry/list";

export const panel =
  "mt-5 grid gap-4 rounded-2xl border border-border bg-card p-5 sm:p-7";
export const title =
  "text-3xl font-semibold tracking-tight break-words sm:text-4xl";
export const heading = "text-xl font-semibold";
export const input = `${controlClass} w-full bg-card`;
export const textarea = `${input} h-auto py-2`;
export function Label({
  children,
  label,
}: {
  children: ReactElement<{ id?: string }>;
  label: string;
}) {
  const id = useId();
  return (
    <div className="grid min-w-0 gap-1.5 text-sm font-medium">
      <label htmlFor={id}>{label}</label>
      {cloneElement(children, { id })}
    </div>
  );
}

export function useMutation(csrf: string) {
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  async function run<T>(
    path: string,
    method: "PUT" | "POST" | "DELETE" | "GET",
    data: object | undefined,
    done: (value: T) => void,
    success = "Alteração salva.",
  ) {
    setBusy(true);
    setError("");
    setMessage("");
    try {
      const result = await mutate<T>(path, method, data, csrf);
      done(result);
      setMessage(success);
    } catch (e) {
      if (e instanceof ApiError && e.status === 401) {
        window.location.replace("/login");
        return;
      }
      setError(
        e instanceof ApiError
          ? e.message
          : "Falha na conexão. Tente novamente.",
      );
    } finally {
      setBusy(false);
    }
  }
  const feedback = (
    <>
      {error && (
        <p role="alert" className="text-sm text-red-800">
          {error}
        </p>
      )}
      {message && (
        <p role="status" className="text-sm text-primary">
          {message}
        </p>
      )}
    </>
  );
  return { run, busy, feedback };
}

export function Submit({
  busy,
  children,
}: {
  busy: boolean;
  children: ReactNode;
}) {
  return (
    <Button type="submit" className="justify-self-start" disabled={busy}>
      {busy ? "Salvando…" : children}
    </Button>
  );
}
