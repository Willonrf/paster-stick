import type { MigrationInterface, QueryRunner } from "typeorm";

export class CreateCreator1796759515277 implements MigrationInterface {
  name = "CreateCreator1796759515277";

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `CREATE TABLE "artist_profiles" ("id" uuid NOT NULL, "user_id" uuid NOT NULL, "slug" character varying(80) NOT NULL, "display_name" character varying(60) NOT NULL, "bio" text, "avatar_url" character varying(300), "social_links" jsonb NOT NULL DEFAULT '{}', "commission_bps" integer NOT NULL DEFAULT '2000', "document_kind" character varying(4) NOT NULL, "document_enc" text NOT NULL, "pix_key_type" character varying(10) NOT NULL, "pix_key_enc" text NOT NULL, "terms_version" character varying(20) NOT NULL, "terms_accepted_at" TIMESTAMP WITH TIME ZONE NOT NULL, "status" character varying(10) NOT NULL DEFAULT 'ATIVO', "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), CONSTRAINT "UQ_2369a181588cf88b39cd0196c2b" UNIQUE ("user_id"), CONSTRAINT "UQ_f931aed22cc9880e9d4c9f3b160" UNIQUE ("slug"), CONSTRAINT "CHK_artist_profiles_status" CHECK ("status" IN ('ATIVO', 'SUSPENSO')), CONSTRAINT "CHK_artist_profiles_document_kind" CHECK ("document_kind" IN ('CPF', 'CNPJ')), CONSTRAINT "CHK_artist_profiles_commission" CHECK ("commission_bps" BETWEEN 0 AND 10000), CONSTRAINT "PK_4457bb7bbd07298b2baa4f0b669" PRIMARY KEY ("id"))`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE "artist_profiles"`);
  }
}
