# Paster Stick

Plataforma de venda de adesivos com impressão de alta qualidade, feita para valorizar a arte humana: **"Na era da IA, o que é humano vale ainda mais"**.

O site liga dois lados: **artistas** enviam artes para curadoria e recebem comissão a cada venda, e **fãs** compram os adesivos numa loja com Pix, cartão e frete calculado por CEP. A equipe interna opera pedidos, produção, expedição e repasses num painel administrativo.

> As regras de negócio, as decisões e as convenções de código ficam no [`AGENTS.md`](AGENTS.md), que é a fonte de verdade do projeto. O plano de evolução pós-MVP (sprints, segurança primeiro) está no [`plano.md`](plano.md), e o plano detalhado do MVP (justificativas, diagramas e modelo relacional), no [`docs/plano-mvp.md`](docs/plano-mvp.md).

## Sumário

- [O que o sistema tem](#o-que-o-sistema-tem)
- [Stack](#stack)
- [Como rodar localmente](#como-rodar-localmente)
- [Variáveis de ambiente](#variáveis-de-ambiente)
- [Comandos](#comandos)
- [Testes](#testes)
- [Arquitetura](#arquitetura)
- [Deploy](#deploy)
- [Estado do projeto](#estado-do-projeto)

## O que o sistema tem

O sistema tem quatro áreas, cada uma com o próprio público:

| Área          | Caminho        | Público        | O que faz                                                                                            |
| ------------- | -------------- | -------------- | ---------------------------------------------------------------------------------------------------- |
| Institucional | `/`            | Todos          | Manifesto da marca e porta de entrada                                                                |
| Loja          | `/clientzone`  | Clientes (fãs) | Vitrine, busca com filtros, produto, carrinho, checkout, pedidos, conta e privacidade (LGPD)         |
| Artistas      | `/creatorzone` | Artistas       | Cadastro (CPF/CNPJ e Pix cifrados), perfil público, envio de artes, curadoria, vendas e repasses     |
| Administração | `/adm`         | Equipe interna | Painel, pedidos, NF-e, produção (kanban), expedição, catálogo, curadoria, repasses, auditoria e fila |

### Loja (`/clientzone`)

- Vitrine com destaques, novidades, mais vendidos (selos calculados) e Artistas Parceiros.
- Catálogo com filtros (categoria, material, artista, preço) e ordenação. Cada variante combina tamanho (5, 8 ou 12 cm) e material (vinil fosco, vinil brilho ou holográfico), e o produto tem um formato: quadrado, retangular, redondo ou contorno.
- Carrinho anônimo por cookie, mesclado à conta no login. Desconto progressivo por quantidade, cupons e frete por CEP (Melhor Envio, PAC/SEDEX), com frete grátis a partir de um valor configurável.
- Checkout em uma página, com a conta criada dentro dele (senha ou link mágico) e pagamento por **Pix** (QR Code) ou **cartão** (Card Payment Brick do Mercado Pago).
- Acompanhamento do pedido com linha do tempo, rastreio, cancelamento e e-mail a cada mudança de status.
- LGPD: exportação dos dados em JSON e exclusão da conta por anonimização.

### Artistas (`/creatorzone`)

- Cadastro com nome artístico, CPF/CNPJ (inclusive o CNPJ alfanumérico), chave Pix e aceite do termo de parceria versionado.
- Envio de arte direto do navegador para o storage, conferido pelo conteúdo do arquivo (PNG, PDF ou SVG), pela proporção do formato e pela resolução de 300 dpi.
- "Minhas artes": status, comentários da curadoria e histórico de envios. A arte aprovada vira um produto na loja.
- Vendas, extrato da comissão (pendente, disponível e recebido) e repasses.

### Administração (`/adm`, com 2FA obrigatório)

- Painel com vendas, ticket médio, pedidos por status e fila de impressão.
- Pedidos: busca, transições com confirmação, registro manual da NF-e e cancelamento com reembolso automático.
- Produção: quadro kanban por etapa (fila → impressão → corte → conferência → concluído), com registro de falhas.
- Expedição: etiqueta comprada pelo sistema (Melhor Envio) ou rastreio digitado à mão.
- Catálogo, categorias, cupons, faixas de desconto e frete.
- Curadoria com checklist, preço por variante, pedido de ajustes e rejeição com motivo.
- Artistas: comissão editável, extrato e registro de repasses por Pix.
- Auditoria de toda ação administrativa e dead letter da fila de eventos.

## Stack

| Área            | Tecnologia                                                                           |
| --------------- | ------------------------------------------------------------------------------------ |
| Framework       | Next.js (App Router) + React + TypeScript estrito                                    |
| Estilos         | CSS puro (`app/globals.css`), fontes Space Grotesk e Plus Jakarta Sans               |
| Banco           | PostgreSQL 18 (Docker Compose em desenvolvimento, Supabase em produção)              |
| ORM             | TypeORM com `EntitySchema` e migrações versionadas                                   |
| Autenticação    | Better Auth: e-mail/senha (Argon2id), link mágico, 2FA TOTP e papéis próprios (RBAC) |
| Pagamento       | Mercado Pago (API de Orders): Pix e cartão                                           |
| Frete           | Melhor Envio (cotação e etiquetas)                                                   |
| Arquivos        | Cloudflare R2 (API S3, URLs assinadas)                                               |
| E-mail          | Resend                                                                               |
| Validação       | Zod                                                                                  |
| Observabilidade | pino (logs JSON), Sentry, métricas da fila                                           |
| Testes          | Vitest, Testing Library, fast-check, Testcontainers, Playwright, axe                 |

## Como rodar localmente

### Pré-requisitos

- **Node.js 24** (a mesma versão do CI)
- **Docker** (PostgreSQL local e testes de integração)

Nenhuma conta externa é necessária para desenvolver. Sem as credenciais, cada integração usa um substituto local:

| Integração    | Sem credencial em desenvolvimento                                                         |
| ------------- | ----------------------------------------------------------------------------------------- |
| Mercado Pago  | Gateway **simulado**, com botão "Simular Pix pago" e cartões de teste na página do pedido |
| Melhor Envio  | Frete por tabela local de distância entre regiões; etiqueta simulada                      |
| Cloudflare R2 | Arquivos em disco (`.storage/`), servidos por `/api/storage`                              |
| Resend        | E-mails impressos no terminal                                                             |
| Sentry        | Desligado                                                                                 |

### Passo a passo

```bash
# 1. Dependências
npm install

# 2. Variáveis de ambiente
cp .env.example .env
# preencha BETTER_AUTH_SECRET com: openssl rand -base64 32

# 3. Banco de dados
docker compose up -d --wait
npm run db:migrate

# 4. Aplicação (http://localhost:3000)
npm run dev

# 5. Em outro terminal: worker da fila de eventos
npm run worker
```

O **worker** precisa rodar junto com o `npm run dev`: ele envia os e-mails de eventos, confirma os pedidos pagos, cria as impressões, libera comissões e expira os pedidos sem pagamento.

### Primeiro administrador

1. Crie uma conta pela interface (`/cadastro`).
2. Conceda o papel pelo terminal:

   ```bash
   npm run identity:grant -- voce@exemplo.com ADMIN
   ```

3. Entre de novo com a senha e ative o 2FA quando o `/adm` pedir.

Os papéis são `CLIENTE` (padrão), `ARTISTA`, `ADMIN` e `OPERADOR_PRODUCAO`. Para testar a área de artistas, conceda `ARTISTA` e complete o cadastro em `/creatorzone/cadastro`.

### Onde ver os e-mails

Em desenvolvimento os e-mails saem no terminal de quem os envia: o link mágico no terminal do `npm run dev` e os e-mails de eventos (pedido, curadoria etc.) no terminal do `npm run worker`.

### GitHub Codespaces

O encaminhamento de portas muda o `x-forwarded-host`, e as Server Actions são recusadas pela proteção CSRF. Suba assim:

```bash
TRUSTED_ORIGINS=http://localhost:3000,https://<codespace>-3000.app.github.dev npm run dev
```

## Variáveis de ambiente

O [`.env.example`](.env.example) traz todas as variáveis comentadas. As principais:

| Variável                                                                 | Obrigatória | Para quê                                    |
| ------------------------------------------------------------------------ | ----------- | ------------------------------------------- |
| `DATABASE_URL`                                                           | Sempre      | Conexão com o PostgreSQL                    |
| `BETTER_AUTH_SECRET`, `BETTER_AUTH_URL`                                  | Sempre      | Sessões e URL pública do site               |
| `DATA_ENCRYPTION_KEY`                                                    | Produção    | Cifra de CPF/CNPJ e chave Pix (AES-256-GCM) |
| `MIGRATION_DATABASE_URL`                                                 | Produção    | Migrações aplicadas no build da Vercel      |
| `MP_ACCESS_TOKEN`, `NEXT_PUBLIC_MP_PUBLIC_KEY`, `MP_WEBHOOK_SECRET`      | Produção    | Mercado Pago                                |
| `MELHOR_ENVIO_TOKEN`, `MELHOR_ENVIO_USER_AGENT`, `MELHOR_ENVIO_URL`      | Produção    | Frete e etiquetas                           |
| `R2_ACCOUNT_ID`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`, `R2_BUCKET` | Produção    | Armazenamento das artes                     |
| `RESEND_API_KEY`, `MAIL_FROM`                                            | Produção    | Envio de e-mails                            |
| `SENTRY_DSN`, `NEXT_PUBLIC_SENTRY_DSN`                                   | Opcional    | Monitoramento de erros                      |

Em produção a aplicação **se recusa a subir** se faltar uma credencial obrigatória ou se algum substituto de desenvolvimento estiver forçado (`PAYMENT_GATEWAY=simulado`, `FILE_STORAGE=local` etc.).

> **Atenção:** a `DATA_ENCRYPTION_KEY` precisa ser a mesma em todos os ambientes que leem o mesmo banco. Trocá-la deixa ilegíveis os documentos e as chaves Pix já gravados.

## Comandos

### Desenvolvimento

| Comando             | O que faz                                            |
| ------------------- | ---------------------------------------------------- |
| `npm run dev`       | Servidor de desenvolvimento em http://localhost:3000 |
| `npm run worker`    | Consumidor da fila de eventos e jobs agendados       |
| `npm run build`     | Build de produção                                    |
| `npm start`         | Serve o build                                        |
| `npm run lint`      | ESLint (inclui as fronteiras entre módulos)          |
| `npm run typecheck` | Tipos de rota do Next.js + `tsc --noEmit`            |
| `npm run format`    | Prettier no projeto inteiro                          |

### Banco de dados

| Comando                                                            | O que faz                                    |
| ------------------------------------------------------------------ | -------------------------------------------- |
| `docker compose up -d --wait`                                      | Sobe o PostgreSQL local                      |
| `npm run db:migrate`                                               | Aplica as migrações pendentes                |
| `npm run db:revert`                                                | Desfaz a última migração                     |
| `npm run db:migration:generate -- src/shared/db/migrations/<Nome>` | Gera uma migração pelas diferenças do schema |
| `npm run db:migration:create -- src/shared/db/migrations/<Nome>`   | Cria uma migração vazia para SQL à mão       |

Toda migração nova precisa ser registrada em `src/shared/db/migrations/index.ts`.

### Utilitários

| Comando                                        | O que faz                                                          |
| ---------------------------------------------- | ------------------------------------------------------------------ |
| `npm run identity:grant -- <email> <PAPEL...>` | Concede papéis a um usuário já cadastrado (com auditoria)          |
| `npm run auth:schema`                          | Mostra o SQL que falta no banco para a configuração do Better Auth |
| `npm run storage:check`                        | Envia, lê e apaga um arquivo no R2 para conferir as credenciais    |

## Testes

| Comando                    | O que roda                                                               |
| -------------------------- | ------------------------------------------------------------------------ |
| `npm test`                 | Todos os testes do Vitest                                                |
| `npm run test:unit`        | Unitários e de propriedade (sem Docker)                                  |
| `npm run test:integration` | Integração com PostgreSQL descartável (Testcontainers, exige Docker)     |
| `npm run test:coverage`    | Testes com cobertura (falha abaixo de **85%**)                           |
| `npm run test:e2e`         | Playwright em desktop e celular, com verificação de acessibilidade (axe) |

Antes do primeiro E2E, instale o navegador:

```bash
npx playwright install chromium
```

O CI (GitHub Actions) roda lint → typecheck → unitários → integração → build → E2E → OWASP ZAP em todo PR e em todo push no `master`.

## Arquitetura

É um **monolito modular**: um único app Next.js dividido em módulos com fronteiras rígidas, e arquitetura hexagonal (portas e adaptadores) dentro de cada um.

```
app/                 # Rotas e telas (loja, creatorzone, adm, webhooks)
src/
  modules/<modulo>/
    domain/          # Regras puras: entidades, máquinas de estado, cálculos
    application/     # Casos de uso
    infra/           # TypeORM e integrações externas
    events.ts        # Contratos dos eventos publicados
    index.ts         # API pública do módulo
  shared/            # Banco, fila de eventos, auth, dinheiro, cripto, storage, logs
worker/              # Processo consumidor da fila
scripts/             # Utilitários de linha de comando
tests/e2e/           # Playwright
```

**Módulos:** `identity`, `catalog`, `pricing`, `cart`, `ordering`, `payment`, `production`, `shipping`, `creator`, `curation`, `payout`, `notification` e `audit`.

Princípios:

- Um módulo nunca acessa as tabelas de outro. Os módulos conversam por **eventos** ou pela API pública (`index.ts`), e o ESLint (`eslint-plugin-boundaries`) bloqueia o resto.
- **Transactional Outbox**: o caso de uso grava a mudança e o evento na mesma transação, e o worker entrega o evento aos handlers (idempotentes, com retry e dead letter).
- O fluxo de compra é uma **saga**: pagamento → pedido pago → NF-e → impressão → envio, com compensação no cancelamento (reembolso, retirada da fila e estorno de comissão).
- Dinheiro sempre em centavos (inteiros), percentuais em basis points, e preço sempre calculado no servidor.

A explicação completa (eventos, ciclo do pedido, curadoria, comissões e segurança) está no [`AGENTS.md`](AGENTS.md).

## Deploy

| Peça      | Onde                                                                  |
| --------- | --------------------------------------------------------------------- |
| Aplicação | Vercel (`npm run vercel-build` aplica as migrações e faz o build)     |
| Banco     | Supabase (PostgreSQL)                                                 |
| Worker    | Render, Web Service gratuito definido em [`render.yaml`](render.yaml) |
| Arquivos  | Cloudflare R2                                                         |

Resumo da configuração:

- **Supabase:** `DATABASE_URL` aponta para o pooler em modo transação (porta 6543) e `MIGRATION_DATABASE_URL` para o pooler em modo sessão (porta 5432), ambos com `?sslmode=require&uselibpqcompat=true`. Desative a Data API.
- **Render:** o worker responde `GET /health` e `GET /metrics`. O workflow `keepalive-worker.yml` evita que ele hiberne quando a variável de repositório `RENDER_WORKER_URL` está definida.
- **Mercado Pago:** configure o webhook com o evento **Order** apontando para `https://<domínio>/api/webhooks/payment`.

Os detalhes de cada passo estão na seção "Comandos" do [`AGENTS.md`](AGENTS.md).

## Estado do projeto

O MVP está **completo no código** (etapas 1 a 8: fundação, fila e autenticação, catálogo, carrinho e frete, checkout e pagamento, operação, artistas, comissões e endurecimento).

Próximos passos:

| #   | Etapa                                                                          |
| --- | ------------------------------------------------------------------------------ |
| 9   | Go-live: deploy, credenciais de produção e conferência dos critérios de pronto |
| 10  | SEO e rotas curtas em português (`/adesivos`, `/artistas`, `/carrinho`…)       |
| 11  | Navegação da loja em painéis laterais (mini-carrinho, gavetas)                 |
| 12  | Teste do equipamento de impressão e corte                                      |
| 13  | Editor de enquadramento e arquivos da arte                                     |
| 14  | Lotes de impressão (folha montada, imprimir e cortar)                          |

O detalhamento de cada etapa está em "Próximas tarefas", no [`AGENTS.md`](AGENTS.md).
