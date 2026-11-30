import type { NextConfig } from "next";

const config: NextConfig = {
  output: "standalone",
  poweredByHeader: false,
  async headers() {
    const portalHeaders = [
      { key: "Cache-Control", value: "private, no-store" },
      { key: "X-Robots-Tag", value: "noindex, nofollow, noarchive" },
      { key: "Referrer-Policy", value: "no-referrer" },
    ];
    const workspace = [
      "/dashboard/:path*",
      "/configuracoes/:path*",
      "/clientes/:path*",
      "/equipamentos/:path*",
      "/catalogo/:path*",
      "/orcamentos/:path*",
      "/ordens/:path*",
      "/recorrencia/:path*",
      "/notificacoes/:path*",
    ].map((source) => ({
      source,
      headers: [
        { key: "Cache-Control", value: "private, no-store" },
        { key: "X-Robots-Tag", value: "noindex" },
        { key: "Referrer-Policy", value: "same-origin" },
      ],
    }));
    return [
      ...workspace,
      { source: "/acompanhar/:path*", headers: portalHeaders },
      { source: "/api/v1/portal/:path*", headers: portalHeaders },
      {
        source: "/acompanhar/:token",
        headers: [
          {
            key: "Content-Security-Policy",
            value:
              "default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; object-src 'none'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'",
          },
        ],
      },
    ];
  },
  async rewrites() {
    const api = process.env.INTERNAL_API_URL ?? "http://backend:8000";
    return {
      fallback: [
        { source: "/api/v1/:path*", destination: `${api}/api/v1/:path*` },
      ],
    };
  },
};

export default config;
