# Go-live: passo a passo

Roteiro para pôr a Paster Stick no ar: Vercel (site), Render (worker), Supabase (banco), Cloudflare R2 (arquivos), Resend (e-mail), Mercado Pago (pagamento) e Melhor Envio (frete). As regras por trás de cada passo estão no [`AGENTS.md`](../AGENTS.md) (Comandos, Pagamentos, Arquivos, Expedição); aqui fica só a ordem e o que conferir.

Siga na ordem: os segredos de um passo são usados nos seguintes. Guarde cada um num cofre de senhas antes de colar nos painéis.

## 1. Chaves geradas uma vez

```sh
openssl rand -base64 32   # BETTER_AUTH_SECRET (só no site)
openssl rand -base64 32   # DATA_ENCRYPTION_KEY (site e worker, a mesma)
```

A `DATA_ENCRYPTION_KEY` cifra o CPF dos pedidos e o CPF/CNPJ e a chave Pix dos artistas. Trocar ou perder a chave deixa esses dados ilegíveis para sempre: ela vai igual na Vercel e no Render e não muda depois.

## 2. Banco (Supabase)

1. Crie o projeto na região São Paulo (`sa-east-1`).
2. Em **Project Settings → Data API**, desative a Data API: as tabelas ficam no schema `public` sem RLS.
3. Em **Connect**, copie as duas URLs do pooler e acrescente `?sslmode=require&uselibpqcompat=true`:
   - `DATABASE_URL`: modo **transação**, porta **6543** (site e worker);
   - `MIGRATION_DATABASE_URL`: modo **sessão**, porta **5432** (só no ambiente Production da Vercel; a conexão direta é só IPv6 e o build da Vercel não a alcança).

## 3. Arquivos (Cloudflare R2)

1. Crie um bucket **privado**.
2. Em **R2 → Manage API tokens**, crie um token com **Object Read & Write só neste bucket**. Anote o `R2_ACCOUNT_ID`, o `R2_ACCESS_KEY_ID`, o `R2_SECRET_ACCESS_KEY` e o `R2_BUCKET`.
3. Configure o CORS do bucket: `AllowedOrigins` = `https://<seu-domínio>`, `AllowedMethods` = `PUT`, `GET` e `AllowedHeaders` = `content-type`.
4. Confira com as variáveis num `.env` local: `npm run storage:check` envia, lê e apaga um arquivo pequeno.

## 4. E-mail (Resend)

1. Verifique o domínio do remetente (registros SPF e DKIM no DNS).
2. Crie a chave (`RESEND_API_KEY`, começa com `re_`).
3. Defina o remetente, num endereço do domínio verificado: `MAIL_FROM="Paster Stick <nao-responda@seu-dominio>"`.

## 5. Pagamento (Mercado Pago)

1. No [painel de desenvolvedores](https://www.mercadopago.com.br/developers/panel), use a aplicação da **conta real** (não a vendedora de teste) e ative as credenciais de produção. Elas começam com `APP_USR-`:
   - `MP_ACCESS_TOKEN`;
   - `NEXT_PUBLIC_MP_PUBLIC_KEY`.
2. Em **Webhooks**, configure a URL `https://<seu-domínio>/api/webhooks/payment` com o evento **Order** e copie a chave secreta para `MP_WEBHOOK_SECRET`.
3. Depois do primeiro pagamento real, confira a nota de **qualidade da integração** (mínimo 73).

## 6. Frete (Melhor Envio)

1. Na conta **de produção** (separada da sandbox), crie o app na Área Dev. Gere o token (`MELHOR_ENVIO_TOKEN`) com os escopos `shipping-calculate`, `cart-write`, `shipping-checkout`, `shipping-generate`, `shipping-print` e `orders-read`.
2. Defina estas variáveis:
   - `MELHOR_ENVIO_URL=https://melhorenvio.com.br`: vazia, vale o sandbox;
   - `MELHOR_ENVIO_USER_AGENT="Paster Stick (contato@seu-dominio)"`.
3. Ponha saldo na carteira: a compra de etiquetas pelo `/adm` paga com ele.

## 7. Site (Vercel)

1. Importe o repositório. O build usa o script `vercel-build`, que aplica as migrações pendentes numa transação antes do `next build`.
2. Em **Settings → Environment Variables**, no ambiente **Production**, defina:
   - banco e sessão: `DATABASE_URL`, `MIGRATION_DATABASE_URL`, `BETTER_AUTH_SECRET`, `BETTER_AUTH_URL` (= `https://<seu-domínio>`);
   - cifra: `DATA_ENCRYPTION_KEY`;
   - arquivos: `R2_ACCOUNT_ID`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`, `R2_BUCKET`;
   - e-mail: `RESEND_API_KEY`, `MAIL_FROM`;
   - pagamento: `MP_ACCESS_TOKEN`, `NEXT_PUBLIC_MP_PUBLIC_KEY`, `MP_WEBHOOK_SECRET`;
   - frete: `MELHOR_ENVIO_TOKEN`, `MELHOR_ENVIO_USER_AGENT`, `MELHOR_ENVIO_URL`;
   - opcionais: `SENTRY_DSN` e `NEXT_PUBLIC_SENTRY_DSN`.

   **Nunca** defina em produção `PAYMENT_GATEWAY`, `FILE_STORAGE`, `SHIPPING_QUOTER`, `MAIL_TRANSPORT`, `AUTH_RATE_LIMIT` ou `PASSWORD_BREACH_CHECK`: são atalhos de teste.

3. Nos previews, não use a `MIGRATION_DATABASE_URL` de produção: um preview aplicaria migrações ainda não revisadas.
4. Ligue o domínio em **Settings → Domains**.
5. Confira as variáveis antes do deploy:

   ```sh
   npx vercel env pull .env.production --environment=production
   node --env-file=.env.production --import tsx scripts/env-check.ts web
   rm .env.production
   ```

   Cada `✗` impede o go-live; cada `!` é um aviso para avaliar.

## 8. Worker (Render)

1. Em **New → Blueprint**, aponte para o repositório: o `render.yaml` cria o Web Service `paster-stick-worker`.
2. Preencha os segredos pedidos pelo Blueprint: `DATABASE_URL`, `DATA_ENCRYPTION_KEY` (a mesma da Vercel), `R2_*`, `MP_ACCESS_TOKEN`, `RESEND_API_KEY`, `MAIL_FROM`, `BETTER_AUTH_URL` e, opcional, `SENTRY_DSN`.
3. Confira os logs da primeira partida: em produção, o worker roda a mesma checagem do `npm run env:check -- worker` e registra cada problema (`Ambiente do worker`). O plano gratuito não tem Shell; para conferir antes, rode o script localmente com as mesmas variáveis.
4. Abra `https://<worker>.onrender.com/health` (responde `ok`) e `/metrics` (fila).
5. No GitHub, em **Settings → Secrets and variables → Actions → Variables**, crie `RENDER_WORKER_URL` com o endereço do worker. O workflow `keepalive-worker.yml` passa a chamá-lo a cada 10 min.

## 9. Primeiro acesso da equipe

1. Cadastre-se pela tela do site com o e-mail da pessoa administradora.
2. Com a `DATABASE_URL` de produção num `.env` local, rode `npm run identity:grant -- <email> ADMIN` (fica auditado).
3. Entre de novo e ative o 2FA (o `/adm` exige).
4. Configure:
   - `/adm/frete`: CEP de origem, remetente (nome, CNPJ, endereço) e frete grátis. Sem remetente, o rodapé fica sem CNPJ e a compra de etiquetas fica bloqueada;
   - `/adm/catalogo/configuracoes`: prazo de produção e selos;
   - `/adm/pagamentos`: parcelamento;
   - `/adm/descontos`: faixas e cupons;
   - `/adm/producao/folha`: margens da folha, depois da medição da impressora (etapa 12).
5. Cadastre categorias e produtos e publique.

## 10. Critérios de pronto (conferir em produção)

- [ ] Compra real com Pix: o pedido vira PAGO pelo webhook e o e-mail chega.
- [ ] O pedido percorre o ciclo até ENVIADO (NF-e, produção, etiqueta), com e-mail a cada etapa.
- [ ] Um artista envia uma arte, a curadoria aprova e ela aparece publicada.
- [ ] `/adm/fila` sem eventos na dead letter.
- [ ] PageSpeed Insights no domínio: ≥ 90 em performance e acessibilidade na `/` e em `/adesivos`.
- [ ] Google Search Console: domínio verificado e `sitemap.xml` enviado.
- [ ] Merchant Center: feed `https://<seu-domínio>/feed/google.xml`, frete (PAC/SEDEX) e política de devolução de 7 dias.

## Se algo der errado

- Erro de servidor: Sentry (com o DSN) e os logs da Vercel e do Render, em JSON, com `service` = `web` ou `worker`.
- Evento parado: `/adm/fila` (reprocessar ou encerrar) e `/metrics` do worker.
- Migração: o `vercel-build` aplica tudo numa transação; se falhar, o deploy não sobe e o banco fica como estava.
