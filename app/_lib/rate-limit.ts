import { headers } from "next/headers";
import { clientIp } from "@/shared/http/client-ip";
import { rateLimit, type RateLimitName } from "@/shared/rate-limit";

/** Mensagem de erro se o IP passou do limite; `null` se pode seguir. */
export async function tooManyAttempts(
  name: RateLimitName,
  subject?: string,
): Promise<string | null> {
  const result = await rateLimit(name, subject ?? clientIp(await headers()));
  if (result.allowed) return null;
  const minutes = Math.ceil(result.retryAfterSeconds / 60);
  return `Muitas tentativas. Tente de novo em ${minutes} min.`;
}
