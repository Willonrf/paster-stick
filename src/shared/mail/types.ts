export interface MailMessage {
  to: string;
  subject: string;
  html: string;
  text: string;
}

/** Porta de envio de e-mail. Adapters: Resend, console (desenvolvimento) e memória (testes). */
export interface Mailer {
  send(message: MailMessage): Promise<void>;
}
