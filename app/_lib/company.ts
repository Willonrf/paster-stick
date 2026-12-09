import "server-only";
import { cache } from "react";
import { getSender } from "@/modules/shipping";
import { formatCnpj } from "@/shared/documents";

export interface Company {
  name: string;
  cnpj: string;
  address: string;
  email: string;
}

/**
 * Identificação da loja (Decreto 7.962/2013: nome, CNPJ, endereço e
 * contato visíveis): os dados do remetente cadastrados no /adm/frete.
 * null enquanto não forem cadastrados. Uma consulta por requisição.
 */
export const getCompany = cache(async (): Promise<Company | null> => {
  const sender = await getSender();
  if (!sender) return null;
  const street = [sender.street, sender.number, sender.complement]
    .filter(Boolean)
    .join(", ");
  return {
    name: sender.name,
    cnpj: formatCnpj(sender.companyDocument),
    address: `${street} · ${sender.district} · ${sender.city}/${sender.state}`,
    email: sender.email,
  };
});
