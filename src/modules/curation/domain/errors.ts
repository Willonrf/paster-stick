/** Regra da curadoria (ou do arquivo da arte) violada; a mensagem vai para a tela. */
export class CurationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "CurationError";
  }
}
