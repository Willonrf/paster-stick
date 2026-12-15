import type { NextConfig } from "next";
import { securityHeaders } from "./src/shared/http/security-headers";

// Origens extras confiáveis (ex.: localhost encaminhado pelo Codespaces),
// separadas por vírgula. As mesmas valem para o Better Auth.
const trustedHosts = (process.env.TRUSTED_ORIGINS ?? "")
  .split(",")
  .map((origin) => origin.trim())
  .filter(Boolean)
  .map((origin) => new URL(origin).host);

const nextConfig: NextConfig = {
  // CSP, HSTS, nosniff e cia. em todas as respostas
  async headers() {
    return [
      {
        source: "/:path*",
        headers: securityHeaders({
          dev: process.env.NODE_ENV !== "production",
        }),
      },
      // PDF do lote: a tela do lote imprime num iframe (a última regra vale)
      {
        source: "/adm/producao/lotes/:id/arquivos/:nome",
        headers: securityHeaders({
          dev: process.env.NODE_ENV !== "production",
          framedBySelf: true,
        }),
      },
    ];
  },
  // A loja saiu de /clientzone (D3): links antigos e indexados continuam valendo
  async redirects() {
    return [
      { source: "/clientzone", destination: "/", permanent: true },
      {
        source: "/clientzone/produtos/:path*",
        destination: "/adesivos/:path*",
        permanent: true,
      },
      {
        source: "/clientzone/:path*",
        destination: "/:path*",
        permanent: true,
      },
    ];
  },
  poweredByHeader: false,
  images: {
    // Vitrine gerada das artes (1200 px): o Next.js reduz ao tamanho do card.
    // Sem query string (evita enumerar variações); URLs externas do /adm
    // seguem sem otimização
    localPatterns: [{ pathname: "/imagens/artes/**", search: "" }],
  },
  experimental: {
    // Embute o CSS no HTML: evita uma requisição que bloqueia a renderização em redes lentas
    inlineCss: true,
    serverActions: { allowedOrigins: trustedHosts },
  },
};

export default nextConfig;
