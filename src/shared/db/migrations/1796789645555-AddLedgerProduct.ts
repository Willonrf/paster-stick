import type { MigrationInterface, QueryRunner } from "typeorm";

export class AddLedgerProduct1796789645555 implements MigrationInterface {
  name = "AddLedgerProduct1796789645555";

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "ledger_entries" ADD "product_id" uuid`,
    );
    await queryRunner.query(
      `ALTER TABLE "ledger_entries" ADD "product_name" text`,
    );
    await queryRunner.query(
      `ALTER TABLE "ledger_entries" ADD "quantity" integer`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "ledger_entries" DROP COLUMN "quantity"`,
    );
    await queryRunner.query(
      `ALTER TABLE "ledger_entries" DROP COLUMN "product_name"`,
    );
    await queryRunner.query(
      `ALTER TABLE "ledger_entries" DROP COLUMN "product_id"`,
    );
  }
}
