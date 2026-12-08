import {
  createCipheriv,
  createDecipheriv,
  createHash,
  randomBytes,
} from "node:crypto";

/**
 * Cifra de coluna (`*_enc`) para dados sensíveis (CPF/CNPJ, chave Pix):
 * AES-256-GCM com a chave fora do banco. O `context` (ex.: tabela, coluna e
 * id da linha) entra como dado associado: o texto cifrado copiado para outra
 * linha não decifra. Formato: `v1.<iv>.<tag>.<cifrado>` em base64url.
 */
export interface FieldCipher {
  encrypt(plain: string, context: string): string;
  decrypt(token: string, context: string): string;
}

const VERSION = "v1";

export function makeFieldCipher(key: Buffer): FieldCipher {
  if (key.length !== 32) {
    throw new Error("A chave de cifra precisa de 32 bytes (AES-256).");
  }
  return {
    encrypt(plain, context) {
      const iv = randomBytes(12);
      const cipher = createCipheriv("aes-256-gcm", key, iv);
      cipher.setAAD(Buffer.from(context));
      const data = Buffer.concat([
        cipher.update(plain, "utf8"),
        cipher.final(),
      ]);
      return [VERSION, iv, cipher.getAuthTag(), data]
        .map((part) =>
          typeof part === "string" ? part : part.toString("base64url"),
        )
        .join(".");
    },
    decrypt(token, context) {
      const [version, iv, tag, data] = token.split(".");
      if (version !== VERSION || !iv || !tag || data === undefined) {
        throw new Error("Valor cifrado em formato desconhecido.");
      }
      const decipher = createDecipheriv(
        "aes-256-gcm",
        key,
        Buffer.from(iv, "base64url"),
      );
      decipher.setAAD(Buffer.from(context));
      decipher.setAuthTag(Buffer.from(tag, "base64url"));
      return Buffer.concat([
        decipher.update(Buffer.from(data, "base64url")),
        decipher.final(),
      ]).toString("utf8");
    },
  };
}

let fromEnv: FieldCipher | undefined;

/**
 * Cifra com `DATA_ENCRYPTION_KEY` (32 bytes em base64: `openssl rand
 * -base64 32`). Sem ela, só fora de produção, vale uma chave fixa de
 * desenvolvimento. Lida na primeira vez que alguém cifra, não na carga.
 */
export function fieldCipherFromEnv(
  env: Record<string, string | undefined> = process.env,
): FieldCipher {
  if (fromEnv && env === process.env) return fromEnv;
  const raw = env.DATA_ENCRYPTION_KEY;
  let key: Buffer;
  if (raw) {
    key = Buffer.from(raw, "base64");
    if (key.length !== 32) {
      throw new Error(
        "DATA_ENCRYPTION_KEY precisa ter 32 bytes em base64 (openssl rand -base64 32).",
      );
    }
  } else if (env.NODE_ENV === "production") {
    throw new Error("DATA_ENCRYPTION_KEY não definida em produção.");
  } else {
    key = createHash("sha256").update("paster-stick-dev-only").digest();
  }
  const cipher = makeFieldCipher(key);
  if (env === process.env) fromEnv = cipher;
  return cipher;
}
