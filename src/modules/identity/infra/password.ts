import { hash, verify } from "@node-rs/argon2";

// Argon2id com os parâmetros recomendados pela OWASP (19 MiB, 2 iterações).
const options = { memoryCost: 19_456, timeCost: 2, parallelism: 1 };

export const hashPassword = (password: string) => hash(password, options);

export const verifyPassword = ({
  hash: digest,
  password,
}: {
  hash: string;
  password: string;
}) => verify(digest, password).catch(() => false);
