import type { AccessDenial } from "@/modules/identity";

/** Aceita só caminhos internos (evita redirecionamento aberto para outro site). */
export function safeNext(value: unknown, fallback = "/clientzone/conta") {
  return typeof value === "string" &&
    value.startsWith("/") &&
    !value.startsWith("//") &&
    !value.startsWith("/\\")
    ? value
    : fallback;
}

/** Para onde mandar quem não pode acessar `path`. */
export function deniedDestination(reason: AccessDenial, path: string): string {
  const next = encodeURIComponent(path);
  switch (reason) {
    case "login":
      return `/entrar?proximo=${next}`;
    case "two-factor":
      return `/clientzone/conta/seguranca?proximo=${next}`;
    case "forbidden":
      return "/acesso-negado";
  }
}
