type ErrorDetail = {
  code: string;
  message: string;
  fields: Record<string, string>;
};

export class ApiError extends Error {
  constructor(
    public readonly status: number,
    public readonly detail: ErrorDetail,
  ) {
    super(detail.message);
  }
}

export async function readResponse<T>(response: Response): Promise<T> {
  if (!response.ok) {
    const body = await response.json().catch(() => null);
    throw new ApiError(
      response.status,
      body?.error ?? {
        code: "unavailable",
        message: "Serviço temporariamente indisponível. Tente novamente.",
        fields: {},
      },
    );
  }
  return response.status === 204 ? (undefined as T) : response.json();
}

export async function mutate<T>(
  path: string,
  method: "POST" | "PUT" | "DELETE" | "GET",
  body?: object,
  csrf?: string,
): Promise<T> {
  const headers = new Headers();
  if (body) headers.set("Content-Type", "application/json");
  if (csrf && method !== "GET") headers.set("X-CSRF-Token", csrf);
  const response = await fetch(`/api/v1${path}`, {
    method,
    headers,
    body: body && JSON.stringify(body),
    cache: "no-store",
  });
  return readResponse<T>(response);
}
