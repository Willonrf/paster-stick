import type { Metadata } from "next";
import Link from "next/link";
import { headers } from "next/headers";
import { getCurrentUser } from "@/modules/identity";
import { formatOrderNumber } from "@/modules/ordering";
import {
  RESPONSE_DAYS,
  SUBJECT_LABELS,
  TICKET_SUBJECTS,
  listTicketOrders,
} from "@/modules/support";
import { ContactForm } from "./contact-form";

export const metadata: Metadata = {
  title: "Fale com a gente | Paster Stick",
  description:
    "Central de atendimento da Paster Stick: dúvidas, pedidos, trocas e arrependimento, com protocolo e resposta em até 5 dias.",
  alternates: { canonical: "/ajuda/contato" },
};

/**
 * Central de atendimento (L1), com ou sem conta. Logado, valem o nome e o
 * e-mail da conta e o cliente pode ligar um dos próprios pedidos.
 */
export default async function ContactPage({
  searchParams,
}: PageProps<"/ajuda/contato">) {
  const user = await getCurrentUser(await headers());
  const { assunto, pedido } = await searchParams;
  const orders = user ? await listTicketOrders(user) : [];
  const subject = TICKET_SUBJECTS.find((s) => s === assunto) ?? "";
  const orderId = orders.find((o) => o.id === pedido)?.id ?? "";

  return (
    <article className="stack narrow">
      <p>
        <Link href="/ajuda">← Ajuda</Link>
      </p>
      <h1>Fale com a gente</h1>
      <p>
        Respondemos em até {RESPONSE_DAYS} dias, por e-mail. Cada mensagem
        recebe um protocolo para você acompanhar
        {user ? (
          <>
            {" "}
            em <Link href="/conta/atendimento">Meus chamados</Link>
          </>
        ) : null}
        .
      </p>
      <ContactForm
        signedInAs={user ? { name: user.name, email: user.email } : null}
        subjects={TICKET_SUBJECTS.map((value) => ({
          value,
          label: SUBJECT_LABELS[value],
        }))}
        orders={orders.map((o) => ({
          id: o.id,
          label: formatOrderNumber(o.number),
        }))}
        defaults={{ subject, orderId }}
      />
    </article>
  );
}
