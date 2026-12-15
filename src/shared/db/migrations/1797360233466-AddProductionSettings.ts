import { MigrationInterface, QueryRunner } from "typeorm";

export class AddProductionSettings1797360233466 implements MigrationInterface {
  name = "AddProductionSettings1797360233466";

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `CREATE TABLE "production_settings" ("id" smallint NOT NULL, "sheet" jsonb NOT NULL, CONSTRAINT "CHK_production_settings_single_row" CHECK ("id" = 1), CONSTRAINT "PK_437511024fb54a08505f0a9eb08" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(`ALTER TABLE "print_batches" ADD "margins" jsonb`);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "print_batches" DROP COLUMN "margins"`,
    );
    await queryRunner.query(`DROP TABLE "production_settings"`);
  }
}
