import type { MigrationInterface, QueryRunner } from "typeorm";

export class CreateShipping1796596113538 implements MigrationInterface {
  name = "CreateShipping1796596113538";

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `CREATE TABLE "shipping_settings" ("id" smallint NOT NULL, "origin_postal_code" text, "free_shipping_min_cents" integer, CONSTRAINT "CHK_shipping_settings_single_row" CHECK ("id" = 1), CONSTRAINT "CHK_shipping_settings_origin" CHECK ("origin_postal_code" ~ '^[0-9]{8}$'), CONSTRAINT "CHK_shipping_settings_free_min" CHECK ("free_shipping_min_cents" > 0), CONSTRAINT "PK_68dfc91b9c35017c88d323a1245" PRIMARY KEY ("id"))`,
    );
    // Linha única; CEP de origem e frete grátis definidos no /adm/frete
    await queryRunner.query(
      `INSERT INTO "shipping_settings" ("id") VALUES (1)`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE "shipping_settings"`);
  }
}
