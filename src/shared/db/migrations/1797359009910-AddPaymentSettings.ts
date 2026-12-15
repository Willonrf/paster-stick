import { MigrationInterface, QueryRunner } from "typeorm";

export class AddPaymentSettings1797359009910 implements MigrationInterface {
  name = "AddPaymentSettings1797359009910";

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `CREATE TABLE "payment_settings" ("id" smallint NOT NULL, "max_installments" smallint NOT NULL, "min_installment_cents" integer, CONSTRAINT "CHK_payment_settings_single_row" CHECK ("id" = 1), CONSTRAINT "CHK_payment_settings_installments" CHECK ("max_installments" BETWEEN 1 AND 12), CONSTRAINT "CHK_payment_settings_min_installment" CHECK ("min_installment_cents" > 0), CONSTRAINT "PK_78624861ce2178d6835fb1d9fdf" PRIMARY KEY ("id"))`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE "payment_settings"`);
  }
}
