import {
  digits,
  isValidCnpj,
  isValidCpf,
  normalizeCnpj,
} from "@/shared/documents";
import { CreatorError } from "./errors";

/** CPF (pessoa física) ou CNPJ (MEI/empresa) de quem recebe o repasse. */
export type DocumentKind = "CPF" | "CNPJ";

export interface PayoutDocument {
  kind: DocumentKind;
  /** Sem pontuação. */
  value: string;
}

export const PIX_KEY_TYPES = [
  "CPF",
  "CNPJ",
  "EMAIL",
  "TELEFONE",
  "ALEATORIA",
] as const;
export type PixKeyType = (typeof PIX_KEY_TYPES)[number];

export const PIX_KEY_TYPE_LABELS: Record<PixKeyType, string> = {
  CPF: "CPF",
  CNPJ: "CNPJ",
  EMAIL: "E-mail",
  TELEFONE: "Celular",
  ALEATORIA: "Chave aleatória",
};

export interface PixKey {
  type: PixKeyType;
  /** Como o Banco Central registra: telefone em +55…, e-mail minúsculo. */
  value: string;
}

export const isPixKeyType = (value: unknown): value is PixKeyType =>
  PIX_KEY_TYPES.includes(value as PixKeyType);

/** CPF com 11 dígitos ou CNPJ (numérico ou alfanumérico) com 14 posições. */
export function parseDocument(raw: string): PayoutDocument {
  const cnpj = normalizeCnpj(raw);
  if (cnpj.length === 14) {
    if (!isValidCnpj(cnpj)) throw new CreatorError("CNPJ inválido.");
    return { kind: "CNPJ", value: cnpj };
  }
  const cpf = digits(raw);
  if (cpf.length === 11 && /^[\d.\-\s]+$/.test(raw.trim())) {
    if (!isValidCpf(cpf)) throw new CreatorError("CPF inválido.");
    return { kind: "CPF", value: cpf };
  }
  throw new CreatorError("Informe um CPF (11 dígitos) ou CNPJ (14 posições).");
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

export function parsePixKey(type: PixKeyType, raw: string): PixKey {
  const text = raw.trim();
  switch (type) {
    case "CPF":
    case "CNPJ": {
      let doc;
      try {
        doc = parseDocument(text);
      } catch {
        throw new CreatorError(`Chave Pix: ${type} inválido.`);
      }
      if (doc.kind !== type) {
        throw new CreatorError(`Chave Pix: ${type} inválido.`);
      }
      return { type, value: doc.value };
    }
    case "EMAIL": {
      const email = text.toLowerCase();
      if (email.length > 77 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
        throw new CreatorError("Chave Pix: e-mail inválido.");
      }
      return { type, value: email };
    }
    case "TELEFONE": {
      let phone = digits(text);
      if (phone.length === 13 && phone.startsWith("55")) phone = phone.slice(2);
      // Celular com DDD: 11 dígitos, o terceiro é 9
      if (!/^[1-9]{2}9\d{8}$/.test(phone)) {
        throw new CreatorError(
          "Chave Pix: celular com DDD, 11 dígitos (ex.: 11 91234-5678).",
        );
      }
      return { type, value: `+55${phone}` };
    }
    case "ALEATORIA": {
      const key = text.toLowerCase();
      if (!UUID.test(key)) {
        throw new CreatorError(
          "Chave Pix: a chave aleatória tem 32 letras e números com hífens.",
        );
      }
      return { type, value: key };
    }
  }
}

const hide = (s: string) => s.replace(/[0-9A-Z]/g, "•");

/** CPF/CNPJ só com o final visível: •••.•••.247-25, ••.•••.•••/0001-81. */
export function maskDocument({ kind, value }: PayoutDocument): string {
  if (kind === "CPF") {
    return `${hide(value.slice(0, 3))}.${hide(value.slice(3, 6))}.${value.slice(6, 9)}-${value.slice(9)}`;
  }
  return `${hide(value.slice(0, 2))}.${hide(value.slice(2, 5))}.${hide(value.slice(5, 8))}/${value.slice(8, 12)}-${value.slice(12)}`;
}

/** Chave Pix reconhecível pelo dono, sem expor o valor inteiro. */
export function maskPixKey({ type, value }: PixKey): string {
  switch (type) {
    case "CPF":
      return maskDocument({ kind: "CPF", value });
    case "CNPJ":
      return maskDocument({ kind: "CNPJ", value });
    case "EMAIL": {
      const [user, domain] = value.split("@");
      return `${user[0]}•••@${domain}`;
    }
    case "TELEFONE":
      return `(${value.slice(3, 5)}) •••••-${value.slice(-4)}`;
    case "ALEATORIA":
      return `${value.slice(0, 8)}-••••-••••-••••-••••••••••••`;
  }
}
