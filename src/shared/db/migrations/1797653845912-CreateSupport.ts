import { MigrationInterface, QueryRunner } from "typeorm";

/** Central de atendimento (L1): chamados e mensagens. Protocolo a partir de #A1001. */

export class CreateSupport1797653845912 implements MigrationInterface {
  name = "CreateSupport1797653845912";

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `CREATE TABLE "support_tickets" ("id" uuid NOT NULL DEFAULT gen_random_uuid(), "number" SERIAL NOT NULL, "customer_id" text, "name" text NOT NULL, "email" text NOT NULL, "subject" text NOT NULL, "order_id" uuid, "order_number" integer, "status" text NOT NULL, "awaiting_since" TIMESTAMP WITH TIME ZONE, "closed_at" TIMESTAMP WITH TIME ZONE, "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), CONSTRAINT "UQ_4dbd7a948ea8901cf5742dafc03" UNIQUE ("number"), CONSTRAINT "CHK_support_tickets_status" CHECK ("status" IN ('ABERTO', 'EM_ATENDIMENTO', 'RESPONDIDO', 'ENCERRADO')), CONSTRAINT "CHK_support_tickets_subject" CHECK ("subject" IN ('DUVIDA', 'PEDIDO', 'TROCA_DEFEITO', 'ARREPENDIMENTO', 'ARTISTA', 'OUTRO')), CONSTRAINT "PK_942e8d8f5df86100471d2324643" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `ALTER SEQUENCE "support_tickets_number_seq" RESTART WITH 1001`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_support_tickets_customer" ON "support_tickets"  ("customer_id") `,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_support_tickets_queue" ON "support_tickets"  ("status", "awaiting_since") `,
    );
    await queryRunner.query(
      `CREATE TABLE "support_messages" ("id" uuid NOT NULL DEFAULT gen_random_uuid(), "ticket_id" uuid NOT NULL, "author" text NOT NULL, "author_id" text, "internal" boolean NOT NULL DEFAULT false, "body" text NOT NULL, "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), CONSTRAINT "CHK_support_messages_author" CHECK ("author" IN ('CLIENTE', 'EQUIPE')), CONSTRAINT "PK_2aa37479e71ef29cbf4dba2b1a2" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_support_messages_ticket" ON "support_messages"  ("ticket_id", "created_at") `,
    );
    await queryRunner.query(
      `ALTER TABLE "support_messages" ADD CONSTRAINT "FK_d5e0c744062d01ccda719d7ef17" FOREIGN KEY ("ticket_id") REFERENCES "support_tickets"("id") ON DELETE CASCADE ON UPDATE NO ACTION`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "support_messages" DROP CONSTRAINT "FK_d5e0c744062d01ccda719d7ef17"`,
    );
    await queryRunner.query(
      `DROP INDEX "public"."IDX_support_messages_ticket"`,
    );
    await queryRunner.query(`DROP TABLE "support_messages"`);
    await queryRunner.query(`DROP INDEX "public"."IDX_support_tickets_queue"`);
    await queryRunner.query(
      `DROP INDEX "public"."IDX_support_tickets_customer"`,
    );
    await queryRunner.query(`DROP TABLE "support_tickets"`);
  }
}
