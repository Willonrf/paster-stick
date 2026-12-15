import { MigrationInterface, QueryRunner } from "typeorm";

export class AddArtworkFraming1796828164038 implements MigrationInterface {
  name = "AddArtworkFraming1796828164038";

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "artwork_submissions" ADD "framing" jsonb`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "artwork_submissions" DROP COLUMN "framing"`,
    );
  }
}
