import type { Metadata } from "next";
import Link from "next/link";
import {
  MAX_SAVED_ADDRESSES,
  formatAddressLine,
  listSavedAddresses,
} from "@/modules/ordering";
import {
  makeDefaultAddressAction,
  removeAddressAction,
} from "../../../_lib/address-actions";
import { guardArea } from "../../../_lib/guard";
import { AddressForm } from "./address-form";

export const metadata: Metadata = { title: "Endereços | Paster Stick" };

const PAGE = "/conta/enderecos";

/** Endereços guardados na conta (L2): até 5, um padrão, usados no checkout. */
export default async function AddressesPage({
  searchParams,
}: PageProps<"/conta/enderecos">) {
  const user = await guardArea("conta", PAGE);
  const { editar, salvo } = await searchParams;
  const addresses = await listSavedAddresses(user);
  const editing = addresses.find((entry) => entry.id === editar) ?? null;
  const full = addresses.length >= MAX_SAVED_ADDRESSES;

  return (
    <div className="stack narrow">
      <p>
        <Link href="/conta">← Minha conta</Link>
      </p>
      <h1>Endereços</h1>
      <p className="muted">
        Guarde até {MAX_SAVED_ADDRESSES} endereços para preencher a entrega no
        checkout. Mudar ou apagar um endereço não altera os pedidos já feitos.
      </p>
      {salvo === "1" && (
        <p className="alert" role="status">
          Endereço guardado.
        </p>
      )}

      {addresses.length > 0 && (
        <ul className="address-list" aria-label="Endereços guardados">
          {addresses.map((entry) => {
            const name = entry.label ?? entry.address.recipient;
            return (
              <li key={entry.id} className="card stack address-card">
                <p>
                  <strong>{name}</strong>
                  {entry.isDefault && (
                    <span className="badge badge-inline">Padrão</span>
                  )}
                </p>
                <p>
                  {entry.label && <>{entry.address.recipient} · </>}
                  {formatAddressLine(entry.address)}
                </p>
                <div className="inline-form">
                  <Link
                    href={`${PAGE}?editar=${entry.id}#endereco`}
                    className="btn btn-outline btn-sm"
                    aria-label={`Editar ${name}`}
                  >
                    Editar
                  </Link>
                  {!entry.isDefault && (
                    <form action={makeDefaultAddressAction}>
                      <input type="hidden" name="id" value={entry.id} />
                      <button
                        className="btn btn-outline btn-sm"
                        aria-label={`Tornar padrão: ${name}`}
                      >
                        Tornar padrão
                      </button>
                    </form>
                  )}
                  <form action={removeAddressAction}>
                    <input type="hidden" name="id" value={entry.id} />
                    <button className="btn-link" aria-label={`Apagar ${name}`}>
                      Apagar
                    </button>
                  </form>
                </div>
              </li>
            );
          })}
        </ul>
      )}

      <section className="card stack" aria-labelledby="endereco">
        <h2 id="endereco" className="h3">
          {editing ? "Editar endereço" : "Novo endereço"}
        </h2>
        {editing || !full ? (
          <>
            <AddressForm
              key={editing?.id ?? "novo"}
              editing={editing}
              recipient={user.name}
            />
            {editing && <Link href={PAGE}>Cancelar a edição</Link>}
          </>
        ) : (
          <p>
            Você já guardou {MAX_SAVED_ADDRESSES} endereços. Apague um para
            guardar outro.
          </p>
        )}
      </section>
    </div>
  );
}
