/**
 * Eventos publicados pelo módulo identity.
 * `usuario.cadastrado` v1 é gravado no outbox por trigger no INSERT em users
 * (migração CreateIdentity), na mesma transação do cadastro.
 */
export interface UsuarioCadastradoV1 {
  userId: string;
  email: string;
  name: string;
}

export const USUARIO_CADASTRADO = "usuario.cadastrado";

/**
 * A pessoa excluiu a conta (LGPD): nome e e-mail já foram trocados, login e
 * sessões apagados. Consumidores apagam o que não precisam guardar (cart) e
 * tiram o e-mail dos registros que ficam por obrigação legal (ordering).
 */
export interface UsuarioAnonimizadoV1 {
  userId: string;
  /** E-mail que ficou no lugar (único, não entregável). */
  anonymizedEmail: string;
}

export const USUARIO_ANONIMIZADO = "usuario.anonimizado";

/*
 * Avisos de mudança na conta (AS3), gravados no outbox por trigger na mesma
 * transação da mudança (migração AddAccountChangeEvents): o Better Auth usa
 * conexão própria. A anonimização não publica nenhum deles.
 */

/** A senha mudou (troca com a conta aberta ou senha nova pelo e-mail). */
export interface UsuarioSenhaAlteradaV1 {
  userId: string;
  name: string;
  email: string;
}

export const USUARIO_SENHA_ALTERADA = "usuario.senha_alterada";

/** O e-mail da conta mudou (depois do link no endereço novo). */
export interface UsuarioEmailAlteradoV1 {
  userId: string;
  name: string;
  oldEmail: string;
  newEmail: string;
}

export const USUARIO_EMAIL_ALTERADO = "usuario.email_alterado";

/** O 2FA saiu da conta (redefinição pela equipe ou `two-factor/disable` com a senha). */
export interface Usuario2faDesligadoV1 {
  userId: string;
  name: string;
  email: string;
}

export const USUARIO_2FA_DESLIGADO = "usuario.2fa_desligado";
