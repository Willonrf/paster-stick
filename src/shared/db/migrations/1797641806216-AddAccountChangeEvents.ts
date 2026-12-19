import { MigrationInterface, QueryRunner } from "typeorm";

/**
 * Avisos de mudança na conta (AS3): o Better Auth grava `users` e `accounts`
 * por conexão própria, então os eventos saem por trigger, na mesma transação
 * da mudança (como o `usuario.cadastrado`):
 * - `usuario.email_alterado`: o e-mail mudou (o aviso vai para o antigo);
 * - `usuario.2fa_desligado`: o 2FA saiu (`identity:reset-2fa` ou com a senha);
 * - `usuario.senha_alterada`: a senha mudou (troca logado ou senha nova).
 * A anonimização (LGPD) não avisa: ela troca o e-mail e tira o 2FA de
 * propósito, e a conta deixa de existir para a pessoa.
 */
export class AddAccountChangeEvents1797641806216 implements MigrationInterface {
  name = "AddAccountChangeEvents1797641806216";

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      create function identity_publica_mudanca_usuario() returns trigger
      language plpgsql as $$
      begin
        if new.email is distinct from old.email then
          insert into outbox_events (id, type, version, aggregate_id, payload, occurred_at, available_at, attempts)
          values (
            gen_random_uuid(), 'usuario.email_alterado', 1, new.id::text,
            jsonb_build_object('userId', new.id::text, 'name', new.name,
              'oldEmail', old.email, 'newEmail', new.email),
            now(), now(), 0
          );
        end if;
        if old.two_factor_enabled is true and new.two_factor_enabled is not true then
          insert into outbox_events (id, type, version, aggregate_id, payload, occurred_at, available_at, attempts)
          values (
            gen_random_uuid(), 'usuario.2fa_desligado', 1, new.id::text,
            jsonb_build_object('userId', new.id::text, 'name', new.name, 'email', new.email),
            now(), now(), 0
          );
        end if;
        return new;
      end
      $$`);
    await queryRunner.query(
      `create trigger users_publica_mudanca after update on "users" for each row when (new.anonymized_at is null) execute function identity_publica_mudanca_usuario()`,
    );

    await queryRunner.query(`
      create function identity_publica_senha_alterada() returns trigger
      language plpgsql as $$
      declare
        dono record;
      begin
        select id, name, email into dono from users
         where id = new.user_id and anonymized_at is null;
        if found then
          insert into outbox_events (id, type, version, aggregate_id, payload, occurred_at, available_at, attempts)
          values (
            gen_random_uuid(), 'usuario.senha_alterada', 1, dono.id::text,
            jsonb_build_object('userId', dono.id::text, 'name', dono.name, 'email', dono.email),
            now(), now(), 0
          );
        end if;
        return new;
      end
      $$`);
    await queryRunner.query(
      `create trigger accounts_publica_senha_alterada after update of "password" on "accounts" for each row when (new.provider_id = 'credential' and new.password is distinct from old.password) execute function identity_publica_senha_alterada()`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `drop trigger accounts_publica_senha_alterada on "accounts"`,
    );
    await queryRunner.query(`drop function identity_publica_senha_alterada()`);
    await queryRunner.query(`drop trigger users_publica_mudanca on "users"`);
    await queryRunner.query(`drop function identity_publica_mudanca_usuario()`);
  }
}
