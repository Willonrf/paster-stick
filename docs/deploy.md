# Ambientes e deploy

> Detalhes de produção (Vercel, Supabase, Render) e do Codespaces. Comandos e regras gerais no [`AGENTS.md`](../AGENTS.md); passo a passo do primeiro deploy em [`go-live.md`](go-live.md).

## Site (Vercel + Supabase)

Deploy (Vercel + Supabase): o script `vercel-build` aplica as migrações pendentes (todas numa transação) antes do `next build`, usando `MIGRATION_DATABASE_URL`. A variável é obrigatória no ambiente Production (sem ela o build falha) e opcional nos previews (sem ela as migrações são puladas; não a aponte para o banco de produção, senão um preview aplica migrações ainda não revisadas). No Supabase: `DATABASE_URL` = pooler em modo transação (porta 6543), `MIGRATION_DATABASE_URL` = pooler em modo sessão (porta 5432; a conexão direta é só IPv6 e o build da Vercel não alcança), ambas com `?sslmode=require&uselibpqcompat=true`. Desative a Data API do Supabase: as tabelas ficam no schema `public` sem RLS. `DATA_ENCRYPTION_KEY` (32 bytes em base64, `openssl rand -base64 32`) é obrigatória em produção e precisa ser a mesma em todos os ambientes que leem o mesmo banco: trocá-la deixa ilegíveis os CPF/CNPJ e chaves Pix já gravados.

## Worker (Render)

Worker (Render, plano gratuito): o `render.yaml` (Blueprint) cria o Web Service `paster-stick-worker`. O plano gratuito não tem Background Worker, então o worker roda como Web Service e responde `GET /health` na `PORT` do Render. Deploy automático só depois dos checks do commit no `master` passarem (`autoDeployTrigger: checksPass`; por isso o CI roda também em push para o `master`), e só quando mudam `worker/`, `src/` ou as dependências. O Web Service gratuito hiberna após 15 min sem tráfego; o workflow `keepalive-worker.yml` chama o `/health` a cada 10 min se a variável de repositório `RENDER_WORKER_URL` estiver definida (750 h/mês por workspace: dá para um serviço ligado o mês todo). Hibernado, nada se perde: os eventos esperam no outbox. Segredos (`DATABASE_URL`, `DATA_ENCRYPTION_KEY` igual à do site, `R2_*`, `MP_ACCESS_TOKEN`, `RESEND_API_KEY`, `MAIL_FROM`, `BETTER_AUTH_URL`, `METRICS_TOKEN`) são preenchidos no painel do Render: o worker decifra o CPF dos pedidos e grava os derivados das artes e os arquivos dos lotes no R2. Em produção, o worker confere o próprio ambiente na partida (`checkEnvironment`, o mesmo do `env:check`) e registra nos logs cada variável que falta (o plano gratuito não tem shell).

## Codespaces

No Codespaces, o navegador em `localhost:3000` passa por um encaminhamento que muda o `x-forwarded-host`: suba com `TRUSTED_ORIGINS=http://localhost:3000,https://<codespace>-3000.app.github.dev npm run dev`, senão as Server Actions são recusadas por proteção CSRF.
