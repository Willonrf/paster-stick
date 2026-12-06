import type { Mailer, MailMessage } from "./types";

/** Guarda as mensagens em memória. Use nos testes. */
export function createMemoryMailer(): Mailer & { sent: MailMessage[] } {
  const sent: MailMessage[] = [];
  return {
    sent,
    async send(message) {
      sent.push(message);
    },
  };
}
