import type { Metadata } from "next";
import { headers } from "next/headers";
import Link from "next/link";
import { isStaff, listMyDevices } from "@/modules/identity";
import { ActionForm } from "../../../_components/action-form";
import { TwoFactorSetup } from "../../../_components/two-factor-setup";
import { safeNext } from "../../../_lib/access";
import {
  changePasswordAction,
  signOutDeviceAction,
  signOutOtherDevicesAction,
} from "../../../_lib/auth-actions";
import { guardArea } from "../../../_lib/guard";

export const metadata: Metadata = { title: "Segurança | Paster Stick" };

const dateTime = new Intl.DateTimeFormat("pt-BR", {
  dateStyle: "short",
  timeStyle: "short",
  timeZone: "America/Sao_Paulo",
});
const date = new Intl.DateTimeFormat("pt-BR", {
  dateStyle: "short",
  timeZone: "America/Sao_Paulo",
});

export default async function SecurityPage({
  searchParams,
}: PageProps<"/conta/seguranca">) {
  const user = await guardArea("conta", "/conta/seguranca");
  const next = safeNext((await searchParams).proximo);
  const devices = (await listMyDevices(await headers())) ?? [];
  const others = devices.filter((device) => !device.current);

  return (
    <div className="stack narrow">
      <p>
        <Link href="/conta">← Minha conta</Link>
      </p>
      <h1>Segurança</h1>

      <section className="card stack" aria-labelledby="dois-fatores">
        <h2 id="dois-fatores" className="h3">
          Verificação em duas etapas
        </h2>
        {user.twoFactorEnabled ? (
          <p className="alert" role="status">
            A verificação em duas etapas está ativa na sua conta.
          </p>
        ) : (
          <>
            {isStaff(user) && (
              <p className="field-error" role="alert">
                Contas da equipe precisam ativar a verificação em duas etapas
                para acessar o painel administrativo.
              </p>
            )}
            <p>
              Além da senha, pediremos um código do aplicativo autenticador
              (como Google Authenticator, 1Password ou Authy).
            </p>
            <TwoFactorSetup next={next} />
          </>
        )}
      </section>

      <section className="card stack" aria-labelledby="senha">
        <h2 id="senha" className="h3">
          Trocar a senha
        </h2>
        <p>Ao trocar, os outros aparelhos saem da conta; este continua.</p>
        <ActionForm
          action={changePasswordAction}
          submitLabel="Trocar a senha"
          variant="outline"
        >
          <div className="field">
            <label htmlFor="current-password">Senha atual</label>
            <input
              id="current-password"
              name="currentPassword"
              type="password"
              autoComplete="current-password"
              required
            />
          </div>
          <div className="field">
            <label htmlFor="new-password">Senha nova</label>
            <input
              id="new-password"
              name="password"
              type="password"
              autoComplete="new-password"
              minLength={10}
              maxLength={128}
              aria-describedby="new-password-hint"
              required
            />
            <p id="new-password-hint" className="field-hint">
              Ao menos 10 caracteres. Senhas que aparecem em vazamentos de
              outros sites são recusadas.
            </p>
          </div>
          <div className="field">
            <label htmlFor="confirm-password">Repita a senha nova</label>
            <input
              id="confirm-password"
              name="confirm"
              type="password"
              autoComplete="new-password"
              required
            />
          </div>
        </ActionForm>
      </section>

      <section className="card stack" aria-labelledby="aparelhos">
        <h2 id="aparelhos" className="h3">
          Aparelhos conectados
        </h2>
        <p>
          Onde a sua conta está aberta agora. Não reconhece algum? Desconecte e
          troque a senha.
        </p>
        <ul className="device-list" data-testid="aparelhos">
          {devices.map((device) => (
            <li key={device.id} className="device">
              <div>
                <strong>{device.description}</strong>
                {device.current && (
                  <span className="badge device-current">Este aparelho</span>
                )}
                <p className="field-hint">
                  Entrou em {dateTime.format(device.signedInAt)} · último uso em{" "}
                  {date.format(device.lastUsedAt)}
                </p>
              </div>
              {!device.current && (
                <form action={signOutDeviceAction}>
                  <input type="hidden" name="id" value={device.id} />
                  <button
                    className="btn btn-outline btn-sm"
                    aria-label={`Desconectar ${device.description}, entrou em ${dateTime.format(device.signedInAt)}`}
                  >
                    Desconectar
                  </button>
                </form>
              )}
            </li>
          ))}
        </ul>
        {others.length > 0 && (
          <form action={signOutOtherDevicesAction}>
            <button className="btn btn-outline">
              Sair de todos os outros aparelhos
            </button>
          </form>
        )}
      </section>
    </div>
  );
}
