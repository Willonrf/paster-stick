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
    ];
  },
  poweredByHeader: false,
  experimental: {
    // Embute o CSS no HTML: evita uma requisição que bloqueia a renderização em redes lentas
    inlineCss: true,
    serverActions: { allowedOrigins: trustedHosts },
  },
};

export default nextConfig;
