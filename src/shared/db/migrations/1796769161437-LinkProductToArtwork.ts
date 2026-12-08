import type { MigrationInterface, QueryRunner } from "typeorm";

export class LinkProductToArtwork1796769161437 implements MigrationInterface {
  name = "LinkProductToArtwork1796769161437";

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE "products" ADD "artist_id" uuid`);
    await queryRunner.query(`ALTER TABLE "products" ADD "artwork_id" uuid`);
    await queryRunner.query(
      `ALTER TABLE "products" ADD CONSTRAINT "UQ_6e991f3f735a172619359289d6d" UNIQUE ("artwork_id")`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "products" DROP CONSTRAINT "UQ_6e991f3f735a172619359289d6d"`,
    );
    await queryRunner.query(`ALTER TABLE "products" DROP COLUMN "artwork_id"`);
    await queryRunner.query(`ALTER TABLE "products" DROP COLUMN "artist_id"`);
  }
}
