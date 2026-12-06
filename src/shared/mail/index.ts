import { consoleMailer } from "./console-mailer";
import { createResendMailer } from "./resend-mailer";
import type { Mailer } from "./types";

export { consoleMailer } from "./console-mailer";
export { createMemoryMailer } from "./memory-mailer";
export { createResendMailer } from "./resend-mailer";
export type { Mailer, MailMessage } from "./types";

/**
 * Resend quando RESEND_API_KEY existe; console em desenvolvimento; erro em produção
 * sem chave. MAIL_TRANSPORT=console força o console (E2E contra o build de produção).
 */
export function mailerFromEnv(env: NodeJS.ProcessEnv = process.env): Mailer {
  if (env.MAIL_TRANSPORT === "console") return consoleMailer;
  if (env.RESEND_API_KEY) {
    return createResendMailer({
      apiKey: env.RESEND_API_KEY,
      from: env.MAIL_FROM ?? "Paster Stick <nao-responda@pasterstick.com.br>",
    });
  }
  if (env.NODE_ENV === "production") {
    throw new Error("RESEND_API_KEY não definida em produção");
  }
  return consoleMailer;
}
