/** Para onde o navegador manda o arquivo (sem passar pelo nosso servidor). */
export interface UploadTarget {
  url: string;
  method: "PUT";
  /** Cabeçalhos que o navegador precisa mandar (fazem parte da assinatura). */
  headers: Record<string, string>;
  expiresAt: Date;
}

export interface StoredObject {
  size: number;
  contentType: string | null;
}

/**
 * Porta de arquivos (bucket privado). Upload e download por URL assinada de
 * curta duração; o servidor lê só o começo do arquivo para conferir o tipo.
 */
export interface FileStorage {
  /** URL de PUT para exatamente `size` bytes do tipo `contentType`. */
  uploadUrl(input: {
    key: string;
    contentType: string;
    size: number;
    expiresInSeconds?: number;
  }): Promise<UploadTarget>;
  /** URL de leitura temporária; `filename` força o download com esse nome. */
  downloadUrl(
    key: string,
    options?: { expiresInSeconds?: number; filename?: string },
  ): Promise<string>;
  head(key: string): Promise<StoredObject | null>;
  /** Bytes de `start` até `end` (inclusive), ou o arquivo todo. */
  read(
    key: string,
    range?: { start: number; end: number },
  ): Promise<Uint8Array>;
  delete(key: string): Promise<void>;
  /** Grava pelo servidor (arquivos gerados no worker, como os derivados da arte). */
  write(key: string, bytes: Uint8Array, contentType: string): Promise<void>;
}

/** Chave de objeto: pastas e nome sem "..", espaços ou barra inicial. */
export function assertObjectKey(key: string) {
  if (
    !/^[a-z0-9][a-z0-9/_.-]{0,254}$/i.test(key) ||
    key.includes("..") ||
    key.includes("//")
  ) {
    throw new Error(`Chave de arquivo inválida: ${key}`);
  }
}
