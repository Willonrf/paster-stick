/**
 * IP de quem fez a requisição, para limites e auditoria. Na Vercel o
 * `x-real-ip` vem da borda; `x-forwarded-for` fica de reserva (o primeiro é o
 * cliente). Sem nenhum, todos caem na mesma chave "desconhecido".
 */
export function clientIp(headers: Headers): string {
  const real = headers.get("x-real-ip")?.trim();
  if (real) return real;
  const forwarded = headers.get("x-forwarded-for")?.split(",")[0]?.trim();
  return forwarded || "desconhecido";
}
