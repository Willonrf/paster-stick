/** Regra do cadastro de artista violada; a mensagem vai para a tela. */
export class CreatorError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "CreatorError";
  }
}
