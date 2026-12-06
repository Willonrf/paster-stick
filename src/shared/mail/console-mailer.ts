import type { Mailer } from "./types";

/** Escreve o e-mail no terminal. Padrão em desenvolvimento (inclusive o link mágico). */
export const consoleMailer: Mailer = {
  async send({ to, subject, text }) {
    console.info(`\n[e-mail] Para: ${to}\nAssunto: ${subject}\n\n${text}\n`);
  },
};
