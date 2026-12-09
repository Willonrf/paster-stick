import { MigrationInterface, QueryRunner } from "typeorm";

export class AddArtworkDerivatives1796829281065 implements MigrationInterface {
  name = "AddArtworkDerivatives1796829281065";

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "artwork_submissions" ADD "print_key" text`,
    );
    await queryRunner.query(
      `ALTER TABLE "artwork_submissions" ADD "showcase_key" text`,
    );
    await queryRunner.query(
      `ALTER TABLE "artwork_submissions" ADD "derived_at" TIMESTAMP WITH TIME ZONE`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "artwork_submissions" DROP COLUMN "derived_at"`,
    );
    await queryRunner.query(
      `ALTER TABLE "artwork_submissions" DROP COLUMN "showcase_key"`,
    );
    await queryRunner.query(
      `ALTER TABLE "artwork_submissions" DROP COLUMN "print_key"`,
    );
  }
}
