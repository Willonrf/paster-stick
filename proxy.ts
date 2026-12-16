import { protectAreas } from "./app/_lib/proxy";

// A lógica fica em app/_lib/proxy.ts (coberta pelas regras de fronteira do ESLint).
export const proxy = protectAreas;

export const config = {
  matcher: [
    "/checkout/:path*",
    "/conta/:path*",
    "/creatorzone/:path*",
    "/adm/:path*",
  ],
};
