import type { EntityManager } from "typeorm";

export interface NotificationRecord {
  userId: string;
  eventId: string;
  channel: "email";
  template: string;
}

export interface NotificationLog {
  /** Registra o envio. Retorna false se já existia (evento entregue de novo). */
  register(
    manager: EntityManager,
    record: NotificationRecord,
  ): Promise<boolean>;
}
