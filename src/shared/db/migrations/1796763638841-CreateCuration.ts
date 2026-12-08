import type { MigrationInterface, QueryRunner } from "typeorm";

export class CreateCuration1796763638841 implements MigrationInterface {
  name = "CreateCuration1796763638841";

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `CREATE TABLE "artworks" ("id" uuid NOT NULL DEFAULT gen_random_uuid(), "artist_id" uuid NOT NULL, "title" character varying(80) NOT NULL, "description" text NOT NULL DEFAULT '', "format" text NOT NULL, "status" text NOT NULL DEFAULT 'RASCUNHO', "submissions" integer NOT NULL DEFAULT '0', "submitted_at" TIMESTAMP WITH TIME ZONE, "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "version" integer NOT NULL DEFAULT '1', CONSTRAINT "CHK_artworks_status" CHECK ("status" IN ('RASCUNHO', 'ENVIADA', 'EM_REVISAO', 'AJUSTES_SOLICITADOS', 'APROVADA', 'REJEITADA', 'PUBLICADA', 'DESPUBLICADA')), CONSTRAINT "CHK_artworks_format" CHECK ("format" IN ('QUADRADO', 'RETANGULAR_RETRATO', 'RETANGULAR_PAISAGEM', 'REDONDO')), CONSTRAINT "PK_e452ea65fb5958274badfe245de" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_artworks_artist" ON "artworks"  ("artist_id", "created_at") `,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_artworks_status" ON "artworks"  ("status", "submitted_at") `,
    );
    await queryRunner.query(
      `CREATE TABLE "artwork_submissions" ("id" uuid NOT NULL DEFAULT gen_random_uuid(), "artwork_id" uuid NOT NULL, "number" integer NOT NULL, "file_key" text NOT NULL, "file_kind" text NOT NULL, "file_size" integer NOT NULL, "width" integer, "height" integer, "license_version" character varying(20) NOT NULL, "authorship_declared_at" TIMESTAMP WITH TIME ZONE NOT NULL, "submitted_at" TIMESTAMP WITH TIME ZONE NOT NULL, CONSTRAINT "UQ_498942ba4de7d7e4ce160e4592a" UNIQUE ("file_key"), CONSTRAINT "UQ_artwork_submissions_number" UNIQUE ("artwork_id", "number"), CONSTRAINT "CHK_artwork_submissions_kind" CHECK ("file_kind" IN ('PNG', 'PDF', 'SVG')), CONSTRAINT "PK_70549162484a93bc02d9db9ebfa" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE TABLE "artwork_status_history" ("id" uuid NOT NULL DEFAULT gen_random_uuid(), "artwork_id" uuid NOT NULL, "from_status" text, "to_status" text NOT NULL, "actor_id" text, "comment" text, "at" TIMESTAMP WITH TIME ZONE NOT NULL, CONSTRAINT "PK_68c60ce6ce8e626831075d5f0b8" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_artwork_status_history_artwork" ON "artwork_status_history"  ("artwork_id", "at") `,
    );
    await queryRunner.query(
      `ALTER TABLE "artwork_submissions" ADD CONSTRAINT "FK_a73732dbad94e835486e92ad852" FOREIGN KEY ("artwork_id") REFERENCES "artworks"("id") ON DELETE RESTRICT ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "artwork_status_history" ADD CONSTRAINT "FK_153db17a51929d92078ea7d8fed" FOREIGN KEY ("artwork_id") REFERENCES "artworks"("id") ON DELETE RESTRICT ON UPDATE NO ACTION`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "artwork_status_history" DROP CONSTRAINT "FK_153db17a51929d92078ea7d8fed"`,
    );
    await queryRunner.query(
      `ALTER TABLE "artwork_submissions" DROP CONSTRAINT "FK_a73732dbad94e835486e92ad852"`,
    );
    await queryRunner.query(
      `DROP INDEX "public"."IDX_artwork_status_history_artwork"`,
    );
    await queryRunner.query(`DROP TABLE "artwork_status_history"`);
    await queryRunner.query(`DROP TABLE "artwork_submissions"`);
    await queryRunner.query(`DROP INDEX "public"."IDX_artworks_status"`);
    await queryRunner.query(`DROP INDEX "public"."IDX_artworks_artist"`);
    await queryRunner.query(`DROP TABLE "artworks"`);
  }
}
