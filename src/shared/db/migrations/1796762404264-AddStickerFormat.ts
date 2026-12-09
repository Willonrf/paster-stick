import type { MigrationInterface, QueryRunner } from "typeorm";

export class AddStickerFormat1796762404264 implements MigrationInterface {
  name = "AddStickerFormat1796762404264";

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "products" ADD "format" text NOT NULL DEFAULT 'QUADRADO'`,
    );
    await queryRunner.query(
      `ALTER TABLE "order_items" ADD "format" text NOT NULL DEFAULT 'QUADRADO'`,
    );
    await queryRunner.query(
      `ALTER TABLE "print_jobs" ADD "format" text NOT NULL DEFAULT 'QUADRADO'`,
    );
    await queryRunner.query(
      `ALTER TABLE "products" ADD CONSTRAINT "CHK_products_format" CHECK ("format" IN ('QUADRADO', 'RETANGULAR_RETRATO', 'RETANGULAR_PAISAGEM', 'REDONDO'))`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "products" DROP CONSTRAINT "CHK_products_format"`,
    );
    await queryRunner.query(`ALTER TABLE "print_jobs" DROP COLUMN "format"`);
    await queryRunner.query(`ALTER TABLE "order_items" DROP COLUMN "format"`);
    await queryRunner.query(`ALTER TABLE "products" DROP COLUMN "format"`);
  }
}
