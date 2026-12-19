import { MigrationInterface, QueryRunner } from "typeorm";

/** Endereços guardados na conta (L2): até 5, um padrão por cliente (índice parcial). */
export class AddSavedAddresses1797639212541 implements MigrationInterface {
  name = "AddSavedAddresses1797639212541";

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `CREATE TABLE "saved_addresses" ("id" uuid NOT NULL DEFAULT gen_random_uuid(), "customer_id" text NOT NULL, "label" text, "address" jsonb NOT NULL, "is_default" boolean NOT NULL DEFAULT false, "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), CONSTRAINT "PK_2dcd5492d2ac696c133d461db8b" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_saved_addresses_customer" ON "saved_addresses"  ("customer_id") `,
    );
    await queryRunner.query(
      `CREATE UNIQUE INDEX "UQ_saved_addresses_default" ON "saved_addresses"  ("customer_id") WHERE "is_default"`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP INDEX "public"."UQ_saved_addresses_default"`);
    await queryRunner.query(
      `DROP INDEX "public"."IDX_saved_addresses_customer"`,
    );
    await queryRunner.query(`DROP TABLE "saved_addresses"`);
  }
}
