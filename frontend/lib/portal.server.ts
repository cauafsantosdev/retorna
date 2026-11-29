import "server-only";

export const portalHeaders = {
  "Cache-Control": "private, no-store",
  "Referrer-Policy": "no-referrer",
  "X-Robots-Tag": "noindex, nofollow, noarchive",
};

export function portalRead(path: string, token: string) {
  const api = process.env.INTERNAL_API_URL ?? "http://backend:8000";
  return fetch(`${api}/api/v1/portal${path}`, {
    headers: { Authorization: `Bearer ${token}` },
    cache: "no-store",
    redirect: "error",
    signal: AbortSignal.timeout(15000),
  });
}
