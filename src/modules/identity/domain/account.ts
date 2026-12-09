import { isStaff, type Role } from "./roles";

/** Regra do encerramento de conta violada; a mensagem vai para a tela. */
export class AccountError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "AccountError";
  }
}

/** Nome que fica no lugar do da pessoa (pedidos e auditoria continuam). */
export const ANONYMIZED_NAME = "Conta excluída";

/** E-mail único e impossível de entregar (domínio .invalid, RFC 2606). */
export const anonymizedEmail = (userId: string) =>
  `excluida-${userId}@anonimo.invalid`;

/**
 * Quem pode excluir a própria conta pela tela: só clientes. Artista tem
 * saldo, repasses e produtos à venda (N4: saída despublica em até 30 dias)
 * e a equipe tem ações auditadas: os dois saem pelo atendimento.
 */
export function closeAccountBlocker(roles: readonly Role[]): string | null {
  if (isStaff({ roles: [...roles] })) {
    return "Contas da equipe são encerradas pela administração.";
  }
  if (roles.includes("ARTISTA")) {
    return "Contas de artista são encerradas pelo atendimento, depois do acerto dos repasses e da retirada dos produtos da loja.";
  }
  return null;
}

/** A confirmação é digitar o próprio e-mail (sem diferenciar maiúsculas). */
export const confirmsEmail = (typed: string, email: string) =>
  typed.trim().toLowerCase() === email.trim().toLowerCase();
