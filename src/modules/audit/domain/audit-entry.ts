export interface AuditEntry {
  /** Quem executou a ação (id do usuário) ou null quando foi o sistema. */
  actorId: string | null;
  /** Verbo no formato `<contexto>.<ação>`, ex.: `identity.papeis_alterados`. */
  action: string;
  entityType: string;
  entityId: string;
  before?: Record<string, unknown> | null;
  after?: Record<string, unknown> | null;
  ip?: string | null;
}

export function assertAuditEntry(entry: AuditEntry): AuditEntry {
  if (!/^[a-z_]+\.[a-z_]+$/.test(entry.action)) {
    throw new Error(`Ação de auditoria inválida: ${entry.action}`);
  }
  if (!entry.entityType || !entry.entityId) {
    throw new Error("Auditoria exige entityType e entityId");
  }
  return entry;
}
