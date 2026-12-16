import type { MetadataRoute } from "next";
import { absoluteUrl } from "@/shared/site";

/** Fora dos buscadores: áreas logadas, funil de compra, login e APIs. */
const PRIVATE_PATHS = [
  "/adm",
  "/creatorzone",
  "/conta",
  "/carrinho",
  "/checkout",
  "/entrar",
  "/cadastro",
  "/esqueci-a-senha",
  "/redefinir-senha",
  "/acesso-negado",
  "/api/",
];

export default function robots(): MetadataRoute.Robots {
  return {
    rules: { userAgent: "*", allow: "/", disallow: PRIVATE_PATHS },
    sitemap: absoluteUrl("/sitemap.xml"),
  };
}
