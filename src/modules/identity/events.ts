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
