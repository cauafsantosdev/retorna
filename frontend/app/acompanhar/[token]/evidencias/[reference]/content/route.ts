import { portalTokenPattern } from "@/lib/portal";
import { portalHeaders, portalRead } from "@/lib/portal.server";

const fileHeaders = {
  ...portalHeaders,
  "Content-Security-Policy": "sandbox; default-src 'none'",
  "Cross-Origin-Resource-Policy": "same-origin",
  "X-Content-Type-Options": "nosniff",
};

function unavailable(status: number) {
  return new Response(
    status === 404
      ? "Evidência indisponível."
      : "Não foi possível carregar a evidência. Tente novamente.",
    { status, headers: fileHeaders },
  );
}

export async function GET(
  _request: Request,
  {
    params,
  }: RouteContext<"/acompanhar/[token]/evidencias/[reference]/content">,
) {
  const { token, reference } = await params;
  if (!portalTokenPattern.test(token) || !/^[a-f0-9-]{36}$/.test(reference)) {
    return unavailable(404);
  }
  try {
    const response = await portalRead(
      `/attachments/${reference}/content`,
      token,
    );
    if (!response.ok) {
      await response.body?.cancel();
      return unavailable(response.status);
    }
    const headers = new Headers(fileHeaders);
    for (const name of [
      "Content-Type",
      "Content-Length",
      "Content-Disposition",
    ]) {
      const value = response.headers.get(name);
      if (value) headers.set(name, value);
    }
    return new Response(response.body, { headers });
  } catch {
    return unavailable(503);
  }
}
