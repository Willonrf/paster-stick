import type { Metadata } from "next";
import { isStaff } from "@/modules/identity";
import { TwoFactorSetup } from "../../../_components/two-factor-setup";
import { safeNext } from "../../../_lib/access";
import { guardArea } from "../../../_lib/guard";

export const metadata: Metadata = { title: "Segurança | Paster Stick" };

export default async function SecurityPage({
  searchParams,
}: PageProps<"/clientzone/conta/seguranca">) {
  const user = await guardArea("conta", "/clientzone/conta/seguranca");
  const next = safeNext((await searchParams).proximo);
  return (
    <div className="stack narrow">
      <h1>Segurança</h1>
      {user.twoFactorEnabled ? (
        <p className="alert" role="status">
          A verificação em duas etapas está ativa na sua conta.
        </p>
      ) : (
        <div className="card stack">
          <h2>Verificação em duas etapas</h2>
          {isStaff(user) && (
            <p className="field-error" role="alert">
              Contas da equipe precisam ativar a verificação em duas etapas para
              acessar o painel administrativo.
            </p>
          )}
          <p>
            Além da senha, pediremos um código do aplicativo autenticador (como
            Google Authenticator, 1Password ou Authy).
          </p>
          <TwoFactorSetup next={next} />
        </div>
      )}
    </div>
  );
}
