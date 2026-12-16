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
  /** Tenta a chave atual e depois as anteriores (rotação em andamento). */
  decrypt(token: string, context: string): string;
  /** O valor já está na chave atual (a recifragem pode pular a linha). */
  isCurrent(token: string, context: string): boolean;
}

const VERSION = "v1";

/** Não é um valor cifrado por esta função (nenhuma chave resolve). */
class CipherFormatError extends Error {}

function decryptWith(key: Buffer, token: string, context: string) {
  const [version, iv, tag, data] = token.split(".");
  if (version !== VERSION || !iv || !tag || data === undefined) {
    throw new CipherFormatError("Valor cifrado em formato desconhecido.");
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
}

/**
 * `key` cifra; `previous` só decifram, durante a troca da chave: o GCM
 * recusa a chave errada, então basta tentar uma de cada vez.
 */
export function makeFieldCipher(
  key: Buffer,
  previous: readonly Buffer[] = [],
): FieldCipher {
  for (const candidate of [key, ...previous]) {
    if (candidate.length !== 32) {
      throw new Error("A chave de cifra precisa de 32 bytes (AES-256).");
    }
  }
  const tryKey = (candidate: Buffer, token: string, context: string) => {
    try {
      return decryptWith(candidate, token, context);
    } catch (error) {
      if (error instanceof CipherFormatError) throw error;
      return null; // chave errada ou valor adulterado: o GCM recusa
    }
  };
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
      for (const candidate of [key, ...previous]) {
        const plain = tryKey(candidate, token, context);
        if (plain !== null) return plain;
      }
      throw new Error(
        "Não foi possível decifrar o valor com as chaves atuais.",
      );
    },
    isCurrent(token, context) {
      return tryKey(key, token, context) !== null;
    },
  };
}

/** Cache da cifra do process.env, refeito se alguma das chaves mudar. */
let fromEnv: { keys: string; cipher: FieldCipher } | undefined;

function keyFrom(raw: string, name: string) {
  const key = Buffer.from(raw, "base64");
  if (key.length !== 32) {
    throw new Error(
      `${name} precisa ter 32 bytes em base64 (openssl rand -base64 32).`,
    );
  }
  return key;
}

/**
 * Cifra com `DATA_ENCRYPTION_KEY` (32 bytes em base64: `openssl rand
 * -base64 32`). Sem ela, só fora de produção, vale uma chave fixa de
 * desenvolvimento. Lida na primeira vez que alguém cifra, não na carga.
 * Na troca da chave, `DATA_ENCRYPTION_KEY_PREVIOUS` guarda a antiga (só
 * decifra) até o `npm run crypto:reencrypt` (roteiro em docs/operacao.md).
 */
export function fieldCipherFromEnv(
  env: Record<string, string | undefined> = process.env,
): FieldCipher {
  const keys = `${env.DATA_ENCRYPTION_KEY}|${env.DATA_ENCRYPTION_KEY_PREVIOUS}`;
  if (fromEnv && env === process.env && fromEnv.keys === keys) {
    return fromEnv.cipher;
  }
  const raw = env.DATA_ENCRYPTION_KEY;
  let key: Buffer;
  if (raw) {
    key = keyFrom(raw, "DATA_ENCRYPTION_KEY");
  } else if (env.NODE_ENV === "production") {
    throw new Error("DATA_ENCRYPTION_KEY não definida em produção.");
  } else {
    key = createHash("sha256").update("paster-stick-dev-only").digest();
  }
  const previous = env.DATA_ENCRYPTION_KEY_PREVIOUS
    ? [
        keyFrom(
          env.DATA_ENCRYPTION_KEY_PREVIOUS,
          "DATA_ENCRYPTION_KEY_PREVIOUS",
        ),
      ]
    : [];
  const cipher = makeFieldCipher(key, previous);
  if (env === process.env) fromEnv = { keys, cipher };
  return cipher;
}
