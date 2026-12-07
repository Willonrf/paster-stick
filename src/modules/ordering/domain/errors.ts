/** Regra do pedido violada; a mensagem (pt-BR) pode ir para a interface. */
export class OrderError extends Error {
  name = "OrderError";
}

/** Outra ação alterou o pedido antes (concorrência otimista em `version`). */
export class OrderConflictError extends Error {
  name = "OrderConflictError";
  constructor(orderId: string) {
    super(`O pedido ${orderId} foi alterado por outra ação. Tente de novo.`);
  }
}
