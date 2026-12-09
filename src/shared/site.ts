/**
 * Endereço público do site (sem barra no fim): base de canonical, sitemap,
 * Open Graph e links dos e-mails. É o mesmo BETTER_AUTH_URL do login.
 */
export function siteUrl(
  env: Record<string, string | undefined> = process.env,
): string {
  return (env.BETTER_AUTH_URL ?? "http://localhost:3000").replace(/\/+$/, "");
}

/** Endereço absoluto de um caminho do site (ou o próprio endereço, se já for absoluto). */
export function absoluteUrl(path: string, base = siteUrl()): string {
  return new URL(path, `${base}/`).toString();
}
