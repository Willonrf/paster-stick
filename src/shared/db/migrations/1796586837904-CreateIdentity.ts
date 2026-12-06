import type { MigrationInterface, QueryRunner } from "typeorm";

/**
 * Tabelas do Better Auth (SQL gerado por `npm run auth:schema`) + papéis e o
 * evento `usuario.cadastrado`, publicado por trigger na mesma transação do
 * INSERT (o Better Auth usa conexão própria, sem acesso ao EntityManager).
 */
export class CreateIdentity1796586837904 implements MigrationInterface {
  name = "CreateIdentity1796586837904";

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `create table "users" ("id" uuid default pg_catalog.gen_random_uuid() not null primary key, "name" text not null, "email" text not null unique, "email_verified" boolean not null, "image" text, "created_at" timestamptz default CURRENT_TIMESTAMP not null, "updated_at" timestamptz default CURRENT_TIMESTAMP not null, "two_factor_enabled" boolean not null default false, "roles" jsonb not null default '["CLIENTE"]'::jsonb check (jsonb_typeof("roles") = 'array'))`,
    );
    await queryRunner.query(
      `create table "sessions" ("id" uuid default pg_catalog.gen_random_uuid() not null primary key, "expires_at" timestamptz not null, "token" text not null unique, "created_at" timestamptz default CURRENT_TIMESTAMP not null, "updated_at" timestamptz not null, "ip_address" text, "user_agent" text, "user_id" uuid not null references "users" ("id") on delete cascade)`,
    );
    await queryRunner.query(
      `create table "accounts" ("id" uuid default pg_catalog.gen_random_uuid() not null primary key, "account_id" text not null, "provider_id" text not null, "user_id" uuid not null references "users" ("id") on delete cascade, "access_token" text, "refresh_token" text, "id_token" text, "access_token_expires_at" timestamptz, "refresh_token_expires_at" timestamptz, "scope" text, "password" text, "created_at" timestamptz default CURRENT_TIMESTAMP not null, "updated_at" timestamptz not null)`,
    );
    await queryRunner.query(
      `create table "verifications" ("id" uuid default pg_catalog.gen_random_uuid() not null primary key, "identifier" text not null, "value" text not null, "expires_at" timestamptz not null, "created_at" timestamptz default CURRENT_TIMESTAMP not null, "updated_at" timestamptz default CURRENT_TIMESTAMP not null)`,
    );
    await queryRunner.query(
      `create table "two_factors" ("id" uuid default pg_catalog.gen_random_uuid() not null primary key, "secret" text not null, "backup_codes" text not null, "user_id" uuid not null references "users" ("id") on delete cascade, "verified" boolean, "failed_verification_count" integer, "locked_until" timestamptz)`,
    );
    await queryRunner.query(
      `create table "rate_limits" ("id" uuid default pg_catalog.gen_random_uuid() not null primary key, "key" text not null unique, "count" integer not null, "last_request" bigint not null)`,
    );
    await queryRunner.query(
      `create index "sessions_user_id_idx" on "sessions" ("user_id")`,
    );
    await queryRunner.query(
      `create index "accounts_user_id_idx" on "accounts" ("user_id")`,
    );
    await queryRunner.query(
      `create index "verifications_identifier_idx" on "verifications" ("identifier")`,
    );
    await queryRunner.query(
      `create index "two_factors_secret_idx" on "two_factors" ("secret")`,
    );
    await queryRunner.query(
      `create index "two_factors_user_id_idx" on "two_factors" ("user_id")`,
    );

    await queryRunner.query(`
      create function identity_publica_usuario_cadastrado() returns trigger
      language plpgsql as $$
      begin
        insert into outbox_events (id, type, version, aggregate_id, payload, occurred_at, available_at, attempts)
        values (
          gen_random_uuid(), 'usuario.cadastrado', 1, new.id::text,
          jsonb_build_object('userId', new.id::text, 'email', new.email, 'name', new.name),
          now(), now(), 0
        );
        return new;
      end
      $$`);
    await queryRunner.query(
      `create trigger users_publica_usuario_cadastrado after insert on "users" for each row execute function identity_publica_usuario_cadastrado()`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `drop trigger users_publica_usuario_cadastrado on "users"`,
    );
    await queryRunner.query(
      `drop function identity_publica_usuario_cadastrado()`,
    );
    for (const table of [
      "rate_limits",
      "two_factors",
      "verifications",
      "accounts",
      "sessions",
      "users",
    ]) {
      await queryRunner.query(`drop table "${table}"`);
    }
  }
}
