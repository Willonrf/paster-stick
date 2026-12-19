import { OrderError } from "./errors";
import type { ShippingAddress } from "./order";

/** Quantos endereços cada conta guarda (L2). */
export const MAX_SAVED_ADDRESSES = 5;

/**
 * Endereço guardado na conta (`/conta/enderecos`), que preenche o checkout. O
 * pedido continua gravando o próprio snapshot: mudar ou apagar o endereço
 * salvo não mexe em pedido nenhum.
 */
export interface SavedAddress {
  id: string;
  /** Apelido opcional ("Casa", "Trabalho"). */
  label: string | null;
  address: ShippingAddress;
  isDefault: boolean;
  createdAt: Date;
}

export function assertCanSaveAnother(count: number) {
  if (count >= MAX_SAVED_ADDRESSES) {
    throw new OrderError(
      `Você pode guardar até ${MAX_SAVED_ADDRESSES} endereços. Apague um para guardar outro.`,
    );
  }
}

/** O padrão primeiro; depois, do mais novo para o mais antigo. */
export function sortSavedAddresses(addresses: SavedAddress[]) {
  return [...addresses].sort(
    (a, b) =>
      Number(b.isDefault) - Number(a.isDefault) ||
      b.createdAt.getTime() - a.createdAt.getTime(),
  );
}

/** Uma linha: "Rua X, 10, ap 2 · Bairro · Cidade/UF · CEP 00000-000". */
export function formatAddressLine(address: ShippingAddress) {
  const cep = `${address.postalCode.slice(0, 5)}-${address.postalCode.slice(5)}`;
  const street = [address.street, address.number, address.complement]
    .filter(Boolean)
    .join(", ");
  return `${street} · ${address.district} · ${address.city}/${address.state} · CEP ${cep}`;
}
