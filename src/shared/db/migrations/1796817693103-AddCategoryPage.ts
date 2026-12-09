import { MigrationInterface, QueryRunner } from "typeorm";

export class AddCategoryPage1796817693103 implements MigrationInterface {
  name = "AddCategoryPage1796817693103";

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE "categories" ADD "heading" text`);
    await queryRunner.query(
      `ALTER TABLE "categories" ADD "description" text NOT NULL DEFAULT ''`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "categories" DROP COLUMN "description"`,
    );
    await queryRunner.query(`ALTER TABLE "categories" DROP COLUMN "heading"`);
  }
}
