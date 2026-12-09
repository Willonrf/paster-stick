import type { MigrationInterface, QueryRunner } from "typeorm";

export class CreatePayout1796788752331 implements MigrationInterface {
  name = "CreatePayout1796788752331";

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `CREATE TABLE "ledger_entries" ("id" uuid NOT NULL DEFAULT gen_random_uuid(), "artist_id" uuid NOT NULL, "type" text NOT NULL, "pending_cents" integer NOT NULL, "available_cents" integer NOT NULL, "order_id" uuid, "order_number" integer, "item_position" smallint, "payout_id" uuid, "description" text NOT NULL, "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), CONSTRAINT "CHK_ledger_entries_type" CHECK ("type" IN ('CREDITO_PENDENTE', 'DISPONIVEL', 'ESTORNO', 'REPASSE')), CONSTRAINT "PK_6efcb84411d3f08b08450ae75d5" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_ledger_entries_artist" ON "ledger_entries"  ("artist_id", "created_at") `,
    );
    await queryRunner.query(
      `CREATE UNIQUE INDEX "UQ_ledger_entries_item" ON "ledger_entries"  ("order_id", "item_position", "type") `,
    );
    await queryRunner.query(
      `CREATE TABLE "payouts" ("id" uuid NOT NULL DEFAULT gen_random_uuid(), "artist_id" uuid NOT NULL, "amount_cents" integer NOT NULL, "paid_on" date NOT NULL, "reference" text NOT NULL, "recorded_by" uuid NOT NULL, "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), CONSTRAINT "CHK_payouts_amount" CHECK ("amount_cents" > 0), CONSTRAINT "PK_76855dc4f0a6c18c72eea302e87" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_payouts_artist" ON "payouts"  ("artist_id", "paid_on") `,
    );
    await queryRunner.query(
      `CREATE TABLE "commission_holds" ("order_id" uuid NOT NULL, "release_at" TIMESTAMP WITH TIME ZONE, "released_at" TIMESTAMP WITH TIME ZONE, "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), CONSTRAINT "PK_24736b2d753810fb10797fa7a21" PRIMARY KEY ("order_id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_commission_holds_due" ON "commission_holds"  ("release_at") WHERE "released_at" IS NULL`,
    );
    // Extrato e repasses são somente de inserção: o saldo é derivado
    for (const table of ["ledger_entries", "payouts"]) {
      await queryRunner.query(
        `CREATE FUNCTION ${table}_imutavel() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN RAISE EXCEPTION '${table} é somente de inserção'; END $$`,
      );
      await queryRunner.query(
        `CREATE TRIGGER ${table}_imutavel BEFORE UPDATE OR DELETE ON "${table}" FOR EACH STATEMENT EXECUTE FUNCTION ${table}_imutavel()`,
      );
    }
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    for (const table of ["ledger_entries", "payouts"]) {
      await queryRunner.query(`DROP TRIGGER ${table}_imutavel ON "${table}"`);
      await queryRunner.query(`DROP FUNCTION ${table}_imutavel()`);
    }
    await queryRunner.query(`DROP INDEX "public"."IDX_commission_holds_due"`);
    await queryRunner.query(`DROP TABLE "commission_holds"`);
    await queryRunner.query(`DROP INDEX "public"."IDX_payouts_artist"`);
    await queryRunner.query(`DROP TABLE "payouts"`);
    await queryRunner.query(`DROP INDEX "public"."UQ_ledger_entries_item"`);
    await queryRunner.query(`DROP INDEX "public"."IDX_ledger_entries_artist"`);
    await queryRunner.query(`DROP TABLE "ledger_entries"`);
  }
}
