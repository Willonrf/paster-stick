/** Regra do repasse violada; a mensagem vai para a tela. */
export class PayoutError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "PayoutError";
  }
}
