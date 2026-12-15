import { MigrationInterface, QueryRunner } from "typeorm";

export class AddOrderBuyerContact1797357263340 implements MigrationInterface {
  name = "AddOrderBuyerContact1797357263340";

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "orders" ADD "buyer_document_enc" text`,
    );
    await queryRunner.query(`ALTER TABLE "orders" ADD "buyer_phone" text`);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE "orders" DROP COLUMN "buyer_phone"`);
    await queryRunner.query(
      `ALTER TABLE "orders" DROP COLUMN "buyer_document_enc"`,
    );
  }
}
