import type { NextConfig } from "next";

const config: NextConfig = {
  output: "standalone",
  poweredByHeader: false,
  async headers() {
    return [
      "/dashboard/:path*",
      "/configuracoes/:path*",
      "/clientes/:path*",
      "/equipamentos/:path*",
      "/catalogo/:path*",
      "/orcamentos/:path*",
      "/ordens/:path*",
    ].map((source) => ({
      source,
      headers: [
        { key: "Cache-Control", value: "private, no-store" },
        { key: "X-Robots-Tag", value: "noindex" },
        { key: "Referrer-Policy", value: "same-origin" },
      ],
    }));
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
