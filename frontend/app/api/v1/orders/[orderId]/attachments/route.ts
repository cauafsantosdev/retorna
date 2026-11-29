const uploadHeaders = [
  "cookie",
  "origin",
  "x-csrf-token",
  "content-type",
  "content-length",
];

async function forward(
  request: Request,
  context: RouteContext<"/api/v1/orders/[orderId]/attachments">,
) {
  const { orderId } = await context.params;
  const api = process.env.INTERNAL_API_URL ?? "http://backend:8000";
  const path = `/api/v1/orders/${encodeURIComponent(orderId)}/attachments`;
  const headers = new Headers();
  for (const name of uploadHeaders) {
    const value = request.headers.get(name);
    if (value !== null) headers.set(name, value);
  }

  // The default external rewrite clones the body and can truncate multipart uploads.
  const options: RequestInit & { duplex: "half" } = {
    method: request.method,
    body: request.body,
    duplex: "half",
    headers,
    cache: "no-store",
    signal: request.signal,
  };
  try {
    const response = await fetch(new URL(path, api), options);
    return new Response(response.body, {
      status: response.status,
      headers: {
        "Cache-Control": "no-store",
        "Content-Type":
          response.headers.get("content-type") ?? "application/json",
      },
    });
  } catch {
    return Response.json(
      {
        error: {
          code: "unavailable",
          message: "Serviço temporariamente indisponível. Tente novamente.",
          fields: {},
        },
      },
      { status: 503, headers: { "Cache-Control": "no-store" } },
    );
  }
}

export { forward as GET, forward as POST };
