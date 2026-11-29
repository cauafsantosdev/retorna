import type { FieldValues, Path, UseFormSetError } from "react-hook-form";
import { ApiError } from "@/lib/api";

export function reportError<T extends FieldValues>(
  error: unknown,
  setError: UseFormSetError<T>,
  fields: Path<T>[],
) {
  if (
    error instanceof ApiError &&
    error.status === 401 &&
    error.detail.code === "authentication_required"
  ) {
    window.location.replace("/login");
    return;
  }
  if (error instanceof ApiError) {
    let hasFieldError = false;
    for (const field of fields) {
      const message = error.detail.fields[`body.${field}`];
      if (message) {
        setError(field, { message });
        hasFieldError = true;
      }
    }
    if (hasFieldError) return;
  }
  setError("root", {
    message:
      error instanceof ApiError
        ? error.message
        : "Falha na conexão. Tente novamente.",
  });
}
