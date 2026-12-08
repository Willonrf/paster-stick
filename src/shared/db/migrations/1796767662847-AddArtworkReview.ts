import type { MigrationInterface, QueryRunner } from "typeorm";

export class AddArtworkReview1796767662847 implements MigrationInterface {
  name = "AddArtworkReview1796767662847";

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE "artworks" ADD "approval" jsonb`);
    await queryRunner.query(
      `ALTER TABLE "artwork_status_history" ADD "reason" text`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "artwork_status_history" DROP COLUMN "reason"`,
    );
    await queryRunner.query(`ALTER TABLE "artworks" DROP COLUMN "approval"`);
  }
}
