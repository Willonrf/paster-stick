import { MigrationInterface, QueryRunner } from "typeorm";

export class AddContourFormat1796830470241 implements MigrationInterface {
  name = "AddContourFormat1796830470241";

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "artwork_submissions" ADD "cut_key" text`,
    );
    // Corte em contorno (D1): o CHECK do formato não sai no migration:generate
    await queryRunner.query(
      `ALTER TABLE "products" DROP CONSTRAINT "CHK_products_format"`,
    );
    await queryRunner.query(
      `ALTER TABLE "products" ADD CONSTRAINT "CHK_products_format" CHECK ("format" IN ('QUADRADO', 'RETANGULAR_RETRATO', 'RETANGULAR_PAISAGEM', 'REDONDO', 'CONTORNO'))`,
    );
    await queryRunner.query(
      `ALTER TABLE "artworks" DROP CONSTRAINT "CHK_artworks_format"`,
    );
    await queryRunner.query(
      `ALTER TABLE "artworks" ADD CONSTRAINT "CHK_artworks_format" CHECK ("format" IN ('QUADRADO', 'RETANGULAR_RETRATO', 'RETANGULAR_PAISAGEM', 'REDONDO', 'CONTORNO'))`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "products" DROP CONSTRAINT "CHK_products_format"`,
    );
    await queryRunner.query(
      `ALTER TABLE "products" ADD CONSTRAINT "CHK_products_format" CHECK ("format" IN ('QUADRADO', 'RETANGULAR_RETRATO', 'RETANGULAR_PAISAGEM', 'REDONDO'))`,
    );
    await queryRunner.query(
      `ALTER TABLE "artworks" DROP CONSTRAINT "CHK_artworks_format"`,
    );
    await queryRunner.query(
      `ALTER TABLE "artworks" ADD CONSTRAINT "CHK_artworks_format" CHECK ("format" IN ('QUADRADO', 'RETANGULAR_RETRATO', 'RETANGULAR_PAISAGEM', 'REDONDO'))`,
    );
    await queryRunner.query(
      `ALTER TABLE "artwork_submissions" DROP COLUMN "cut_key"`,
    );
  }
}
