import type { MigrationInterface, QueryRunner } from "typeorm";

export class CreateAuditAndNotifications1796586849991 implements MigrationInterface {
  name = "CreateAuditAndNotifications1796586849991";

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `CREATE TABLE "audit_logs" ("id" uuid NOT NULL DEFAULT gen_random_uuid(), "actor_id" text, "action" text NOT NULL, "entity_type" text NOT NULL, "entity_id" text NOT NULL, "before" jsonb, "after" jsonb, "ip" text, "at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), CONSTRAINT "PK_1bb179d048bbc581caa3b013439" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_audit_logs_entity" ON "audit_logs"  ("entity_type", "entity_id") `,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_audit_logs_actor" ON "audit_logs"  ("actor_id") `,
    );
    await queryRunner.query(
      `CREATE TABLE "notifications" ("id" uuid NOT NULL DEFAULT gen_random_uuid(), "user_id" text NOT NULL, "event_id" uuid NOT NULL, "channel" text NOT NULL, "template" text NOT NULL, "sent_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), CONSTRAINT "UQ_notifications_event_user_template" UNIQUE ("event_id", "user_id", "template"), CONSTRAINT "PK_6a72c3c0f683f6462415e653c3a" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_notifications_user" ON "notifications"  ("user_id") `,
    );
    // audit_logs é imutável: nem a aplicação consegue alterar ou apagar registros
    await queryRunner.query(
      `CREATE FUNCTION audit_logs_imutavel() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN RAISE EXCEPTION 'audit_logs é somente de inserção'; END $$`,
    );
    await queryRunner.query(
      `CREATE TRIGGER audit_logs_imutavel BEFORE UPDATE OR DELETE ON "audit_logs" FOR EACH STATEMENT EXECUTE FUNCTION audit_logs_imutavel()`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TRIGGER audit_logs_imutavel ON "audit_logs"`);
    await queryRunner.query(`DROP FUNCTION audit_logs_imutavel()`);
    await queryRunner.query(`DROP INDEX "public"."IDX_notifications_user"`);
    await queryRunner.query(`DROP TABLE "notifications"`);
    await queryRunner.query(`DROP INDEX "public"."IDX_audit_logs_actor"`);
    await queryRunner.query(`DROP INDEX "public"."IDX_audit_logs_entity"`);
    await queryRunner.query(`DROP TABLE "audit_logs"`);
  }
}
