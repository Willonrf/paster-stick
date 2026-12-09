import type { MigrationInterface, QueryRunner } from "typeorm";

/**
 * Bloqueio progressivo do login por senha (identity), lida por SQL no pool do
 * Better Auth, como as tabelas dele: sem EntitySchema.
 */
export class CreateLoginFailures1796795583338 implements MigrationInterface {
  name = "CreateLoginFailures1796795583338";

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `CREATE TABLE "login_failures" ("email" text NOT NULL, "failures" integer NOT NULL, "locked_until" TIMESTAMP WITH TIME ZONE, "last_failure_at" TIMESTAMP WITH TIME ZONE NOT NULL, CONSTRAINT "PK_login_failures" PRIMARY KEY ("email"))`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE "login_failures"`);
  }
}
