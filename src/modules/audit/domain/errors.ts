/** Regra do /adm/auditoria e da fila violada: a mensagem vai para a tela. */
export class AuditError extends Error {
  name = "AuditError";
}
