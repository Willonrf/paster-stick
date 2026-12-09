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
