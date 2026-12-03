import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  experimental: {
    // Embute o CSS no HTML: evita uma requisição que bloqueia a renderização em redes lentas
    inlineCss: true,
  },
};

export default nextConfig;
