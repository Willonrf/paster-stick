import type { MigrationInterface, QueryRunner } from "typeorm";

/**
 * Conta excluída pela pessoa (LGPD): os dados de acesso são apagados e nome e
 * e-mail trocados; a data fica em `anonymized_at`. Escrita à mão: `users` é
 * do Better Auth e não tem EntitySchema.
 */
export class AddUserAnonymizedAt1796791279242 implements MigrationInterface {
  name = "AddUserAnonymizedAt1796791279242";

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "users" ADD "anonymized_at" TIMESTAMP WITH TIME ZONE`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE "users" DROP COLUMN "anonymized_at"`);
  }
}
