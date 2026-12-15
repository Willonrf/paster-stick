# Paster Stick

A Paster Stick produz adesivos com impressão de alta qualidade. O site começou como uma landing page para artistas; o MVP (construído entre a fundação técnica e dezembro de 2026, ver [Estado do sistema](#estado-do-sistema)) o transformou em uma plataforma de dois lados (artistas ↔ fãs) com e-commerce, área administrativa e área de criadores.

O posicionamento da marca vale para todas as telas: **"Na era da IA, o que é humano vale ainda mais"**. Arte humana, autenticidade e independência do artista.

- `plano.md` é o plano da fase atual (observabilidade em produção: lacunas, decisões em aberto, SLOs, etapas OB1 a OB7 e alertas); `docs/plano-mvp.md` é o plano detalhado do MVP (justificativas, diagramas, modelo relacional completo e referências acadêmicas). Este arquivo traz as regras e decisões que guiam o código; em caso de conflito, **este arquivo prevalece** e o plano deve ser corrigido.
- O que já existe, o que falta para o go-live e o que fica para depois do MVP estão em [Estado do sistema](#estado-do-sistema). Funcionalidade da lista pós-MVP só entra com decisão registrada em [Decisões tomadas](#decisões-tomadas).

## Stack e convenções

- Next.js com App Router e TypeScript (versões em `package.json`)
- Use o mínimo de código necessário e siga as convenções atuais do Next.js
- Estilos em CSS puro (`app/globals.css`), sem Tailwind nem outras bibliotecas de UI
- Fontes carregadas via `next/font/google` em `app/layout.tsx`, expostas como `--font-heading` e `--font-body`
- Prefira Server Components; só use `"use client"` quando houver interatividade (carrinho, formulários, Brick de pagamento, quadro de produção)
- Server Components para leitura; **Server Actions** para mutações; rotas em `app/api/*` só para webhooks e integrações externas
- Todo o texto da página é em português (pt-BR); código (nomes de variáveis, funções, tipos) em inglês, exceto os termos do domínio já definidos (status, nomes de eventos)
- A página precisa ser responsiva, mobile-first
- Cada dependência nova precisa ser justificada na descrição do PR que a introduz

### Stack do MVP

| Área            | Escolha                                                                                                                                            |
| --------------- | -------------------------------------------------------------------------------------------------------------------------------------------------- |
| Banco           | PostgreSQL (Docker Compose em desenvolvimento)                                                                                                     |
| ORM/migrações   | **TypeORM** (`typeorm` + `pg`), detalhes em [Persistência](#persistência-com-typeorm)                                                              |
| Autenticação    | **Better Auth** com sessão em banco, e-mail/senha (Argon2id), link mágico e 2FA TOTP; RBAC próprio, detalhes em [Identidade](#identidade-e-acesso) |
| Pagamento       | **Mercado Pago**, detalhes em [Pagamentos](#pagamentos-com-mercado-pago)                                                                           |
| Frete           | Melhor Envio (Correios PAC/SEDEX)                                                                                                                  |
| Arquivos        | Object storage compatível com S3 (Cloudflare R2), URLs assinadas                                                                                   |
| E-mail          | Resend via API HTTP (porta `Mailer` em `src/shared/mail`); templates em funções TypeScript no módulo `notification`                                |
| Validação       | Zod em toda Server Action e rota                                                                                                                   |
| Senhas          | Argon2id                                                                                                                                           |
| Observabilidade | Logs estruturados (pino), Sentry, métricas da fila                                                                                                 |
| Testes          | Vitest, Testing Library, fast-check, Testcontainers, Playwright, `@axe-core/playwright`                                                            |
| Hospedagem      | Precisa de um **worker persistente** para a fila: Railway/Render/Fly.io, ou Vercel + worker separado                                               |

## Paleta de cores (variáveis em `app/globals.css`)

| Variável         | Cor                             | Uso                                                     |
| ---------------- | ------------------------------- | ------------------------------------------------------- |
| `--primary`      | `#6D28D9` Roxo Elétrico         | Logo, títulos de destaque, bordas ativas, ícones, links |
| `--primary-dark` | `#4C1D95` Roxo Profundo         | Hover de botões secundários, footer, banners            |
| `--cta`          | `#FACC15` Amarelo Marca-Texto   | Botões de conversão, selos "Novo"/"Mais Vendido"        |
| `--accent`       | `#EC4899` Rosa Chiclete         | Tags, detalhes gráficos, alertas de desconto, badges    |
| `--bg`           | `#FAF8FF` Off-White Papel       | Fundo geral da página                                   |
| `--surface`      | `#FFFFFF` Branco Puro           | Fundo dos cards                                         |
| `--text`         | `#1E1B2E` Berinjela Quase Preto | Títulos, preços, textos longos                          |
| `--muted`        | `#5B5470` Cinza Lavanda Escuro  | Descrições, legendas, metadados                         |
| `--border`       | `#E4DDF7` Lilás Suave           | Contornos de cards, inputs, divisores                   |

Regras de uso:

- `--cta` **somente** em ações de conversão ("Adicionar ao carrinho", "Finalizar compra", "Enviar arte") e nos selos "Novo"/"Mais Vendido"; texto sobre ele sempre em `--text` (contraste WCAG AA).
- `--primary`: links, foco, bordas ativas, etapa atual do status. `--accent`: tags, descontos, badges do artista. `--primary-dark`: footer, banners e cabeçalho do `/adm`. `--surface` + `--border`: cards, tabelas e painéis.
- Cada visão tem uma diferença sutil no cabeçalho (selo "Creator" na `/creatorzone`, barra `--primary-dark` no `/adm`) sem quebrar a identidade.
- Componentes reutilizáveis em CSS puro: botão, card, badge, tag, campo de formulário, tabela, linha do tempo de status, quadro kanban.

## Tipografia

- Títulos: Space Grotesk, Bold 700
- Corpo, botões e navegação: Plus Jakarta Sans, Regular 400 e SemiBold 600

## Comandos

- `npm run dev`: servidor de desenvolvimento em http://localhost:3000
- `npm run build`: build de produção
- `npm start`: serve o build
- `npm run lint`: ESLint (flat config em `eslint.config.mjs`, com `eslint-config-next`)
- `npm run format`: formata o projeto com Prettier

- `npm run typecheck`: gera os tipos de rota do Next.js e roda `tsc --noEmit`
- `npm test`: todos os testes do Vitest; `npm run test:unit` (sem Docker) e `npm run test:integration` (sobe um PostgreSQL descartável com Testcontainers, exige Docker)
- `npm run test:coverage`: testes com cobertura; falha abaixo de 85%
- `npm run test:e2e`: Playwright (desktop e mobile, com axe); usa `npm run dev` localmente e o build de produção quando `CI` está definido. Na primeira vez: `npx playwright install chromium`

Banco de dados (copie `.env.example` para `.env` antes):

- `docker compose up -d --wait`: sobe o PostgreSQL local
- `npm run db:migrate`: aplica as migrações pendentes; `npm run db:revert` desfaz a última
- `npm run db:migration:generate -- src/shared/db/migrations/<Nome>`: gera migração a partir das diferenças entre os `EntitySchema` e o banco
- `npm run db:migration:create -- src/shared/db/migrations/<Nome>`: cria migração vazia para SQL escrito à mão

Deploy (Vercel + Supabase): o script `vercel-build` aplica as migrações pendentes (todas numa transação) antes do `next build`, usando `MIGRATION_DATABASE_URL`. A variável é obrigatória no ambiente Production (sem ela o build falha) e opcional nos previews (sem ela as migrações são puladas; não a aponte para o banco de produção, senão um preview aplica migrações ainda não revisadas). No Supabase: `DATABASE_URL` = pooler em modo transação (porta 6543), `MIGRATION_DATABASE_URL` = pooler em modo sessão (porta 5432; a conexão direta é só IPv6 e o build da Vercel não alcança), ambas com `?sslmode=require&uselibpqcompat=true`. Desative a Data API do Supabase: as tabelas ficam no schema `public` sem RLS. `DATA_ENCRYPTION_KEY` (32 bytes em base64, `openssl rand -base64 32`) é obrigatória em produção e precisa ser a mesma em todos os ambientes que leem o mesmo banco: trocá-la deixa ilegíveis os CPF/CNPJ e chaves Pix já gravados.

Worker (Render, plano gratuito): o `render.yaml` (Blueprint) cria o Web Service `paster-stick-worker`. O plano gratuito não tem Background Worker, então o worker roda como Web Service e responde `GET /health` na `PORT` do Render. Deploy automático só depois dos checks do commit no `master` passarem (`autoDeployTrigger: checksPass`; por isso o CI roda também em push para o `master`), e só quando mudam `worker/`, `src/` ou as dependências. O Web Service gratuito hiberna após 15 min sem tráfego; o workflow `keepalive-worker.yml` chama o `/health` a cada 10 min se a variável de repositório `RENDER_WORKER_URL` estiver definida (750 h/mês por workspace: dá para um serviço ligado o mês todo). Hibernado, nada se perde: os eventos esperam no outbox. Segredos (`DATABASE_URL`, `DATA_ENCRYPTION_KEY` igual à do site, `R2_*`, `MP_ACCESS_TOKEN`, `RESEND_API_KEY`, `MAIL_FROM`, `BETTER_AUTH_URL`) são preenchidos no painel do Render: o worker decifra o CPF dos pedidos e grava os derivados das artes e os arquivos dos lotes no R2. Em produção, o worker confere o próprio ambiente na partida (`checkEnvironment`, o mesmo do `env:check`) e registra nos logs cada variável que falta (o plano gratuito não tem shell).

Aplicação:

- `npm run worker`: processo consumidor da fila de eventos e do job de expiração de pedidos (rode junto com o `npm run dev` para os e-mails saírem e os pedidos pagos serem confirmados). `WORKER_HEALTH_PORT` (ou `PORT`, no Render) liga um `GET /health` (o Playwright sobe o worker na porta 3099)
- `npm run identity:grant -- <email> ADMIN`: concede papéis a um usuário já cadastrado (ex.: o primeiro admin), com auditoria
- `npm run auth:schema`: mostra o SQL que falta no banco para a configuração atual do Better Auth (copie para uma migração)
- `npm run env:check -- web|worker`: confere as variáveis de produção do site ou do worker (obrigatórias, formato, credenciais de teste e atalhos de E2E proibidos), sem rede; com o arquivo da Vercel: `node --env-file=.env.production --import tsx scripts/env-check.ts web`
- `npm run storage:check`: envia, lê e apaga um arquivo pequeno no R2 configurado no `.env` (confere credenciais e assinatura)
- `npm run curation:derivados`: gera o arquivo de impressão e a imagem de vitrine das artes enviadas antes do editor de enquadramento (último envio de cada arte sem derivados; rode uma vez depois do deploy da migração `AddArtworkDerivatives`)

No Codespaces, o navegador em `localhost:3000` passa por um encaminhamento que muda o `x-forwarded-host`: suba com `TRUSTED_ORIGINS=http://localhost:3000,https://<codespace>-3000.app.github.dev npm run dev`, senão as Server Actions são recusadas por proteção CSRF.

Em desenvolvimento os e-mails (inclusive o link mágico) saem no terminal de quem os envia: Next.js para o link mágico, worker para os e-mails de eventos.

## Git

- Branch principal: `master`
- Uma branch por tarefa (`feat/`, `fix/`, `docs/`, `chore/`), PR para `master` com CI verde
- Mensagens de commit em português, no imperativo ("Adiciona…", "Configura…")
- O pre-commit (Husky + lint-staged) roda ESLint e Prettier; testes rodam no CI

---

## As visões do sistema

| Visão          | Path           | Público                     | Objetivo                                                                                                                                       |
| -------------- | -------------- | --------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------- |
| E-commerce     | `/` (raiz)     | Clientes (fãs, compradores) | Comprar adesivos com o menor atrito possível e acompanhar pedidos; a `/` é a vitrine e porta de entrada, o manifesto fica em `/manifesto` (D4) |
| Administrativa | `/adm`         | Equipe interna              | Controlar vendas, pedidos, produção, envio e curadoria de artes                                                                                |
| Artistas       | `/creatorzone` | Artistas parceiros          | Enviar artes para curadoria, gerir a vitrine própria e acompanhar vendas                                                                       |

**Loja** (rotas na raiz, em `app/(loja)/`; as antigas `/clientzone/*` redirecionam em 301 pelo `next.config.ts`, D3): vitrine em `/` (destaques, novidades, mais vendidos, artistas, selos de confiança e chamada para artistas), `/manifesto`, `/adesivos` com filtros (categoria, material, artista, preço) e ordenação, `/adesivos/[slug]` com variantes, tabela de desconto, prazo e frete por CEP, `/artistas` e `/artistas/[slug]` ("Artistas Parceiros"), `/carrinho`. Autenticado: `/checkout` (endereço → frete → pagamento → confirmação em uma página), `/conta/pedidos[/id]` (linha do tempo e rastreio), `/conta/dados`, `/conta/enderecos`, `/conta/privacidade` (LGPD).

**`/adm`**: painel (`/adm`: o ADMIN vê vendas, pedidos pagos, ticket médio e adesivos vendidos em 7, 30 ou 90 dias, sem cancelados nem reembolsados, curadoria pendente e artistas a repassar; toda a equipe vê pedidos por status e a fila de impressão por etapa; cada módulo expõe só a contagem: `getSalesSummary`, `countOrdersByStatus`, `countPrintQueue`, `countReviewQueues`), pedidos, produção (kanban), expedição, pagamentos (parcelamento), catálogo (produtos, variantes, preços, categorias, cupons, descontos), curadoria, artistas (comissão, extrato, repasses), clientes (somente leitura), auditoria, fila de eventos (dead letter).

**`/creatorzone`**: onboarding (CPF/CNPJ, chave Pix, termo de parceria), perfil público, submissão de artes, "Minhas artes" (status e comentários da curadoria), vendas e repasses.

## Decisões tomadas

As recomendações da seção 2 do `docs/plano-mvp.md` foram aceitas, com dois ajustes: ORM = TypeORM e gateway = Mercado Pago.

| #   | Decisão                                                                                                                                                                                                                                                                                                                                                         |
| --- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| N1  | **Faturado** = pagamento confirmado **e** NF-e registrada. No MVP a NF-e é registrada manualmente no `/adm` (número + chave).                                                                                                                                                                                                                                   |
| N2  | Comissão = percentual fixo por artista (padrão **20%** sobre o valor líquido do item, em basis points), editável no `/adm`, gravado no item do pedido no momento da venda.                                                                                                                                                                                      |
| N3  | Repasse mensal, mínimo **R$ 50**, por Pix manual no MVP.                                                                                                                                                                                                                                                                                                        |
| N4  | Licença **não exclusiva**, termo aceito a cada envio com versão registrada. Saída do artista despublica os produtos em até 30 dias.                                                                                                                                                                                                                             |
| N5  | Personalizados com arte do cliente: **fora do MVP**.                                                                                                                                                                                                                                                                                                            |
| N6  | Catálogo inicial: tamanhos 5, 8 e 12 cm no lado maior; materiais vinil fosco, vinil brilho e holográfico. Preço por variante. Cada produto segue um **formato** (Quadrado 1:1, Retangular 3:4 retrato ou paisagem, Redondo) que a arte precisa respeitar, conferido no upload da arte (desde 06/12/2026).                                                       |
| N7  | Cupom (percentual ou fixo) + desconto progressivo por quantidade. Brindes ficam para depois.                                                                                                                                                                                                                                                                    |
| N8  | Frete via Melhor Envio (PAC/SEDEX); frete grátis a partir de valor configurável.                                                                                                                                                                                                                                                                                |
| N9  | Prazo de produção: **uma única fonte de verdade** configurável no `/adm`, exibida igual no produto, carrinho e e-mail.                                                                                                                                                                                                                                          |
| N10 | Cancelamento livre até entrar em impressão; depois, só por defeito. Arrependimento de 7 dias (CDC art. 49) respeitado.                                                                                                                                                                                                                                          |
| N11 | Apenas BRL e entrega no Brasil.                                                                                                                                                                                                                                                                                                                                 |
| N12 | Conta obrigatória, mas criada **dentro** do checkout (e-mail + senha ou link mágico), sem etapa separada.                                                                                                                                                                                                                                                       |
| T1  | Gateway: **Mercado Pago**, atrás da porta `PaymentGateway`.                                                                                                                                                                                                                                                                                                     |
| T2  | PostgreSQL.                                                                                                                                                                                                                                                                                                                                                     |
| T3  | **TypeORM** com migrações versionadas.                                                                                                                                                                                                                                                                                                                          |
| T4  | **Better Auth** no lugar do Auth.js (06/12/2026): o Auth.js v5 segue em beta e não suporta sessão em banco no login por senha.                                                                                                                                                                                                                                  |
| T8  | NF-e automática fora do MVP (porta `InvoiceIssuer` com adapter manual).                                                                                                                                                                                                                                                                                         |
| D1  | Corte em **contorno** (na forma da arte) é um quarto formato (`CONTORNO`, N6), com preço por variante definido na curadoria como os demais (09/12/2026).                                                                                                                                                                                                        |
| D2  | Arquivo de corte da ScanNCut em **SVG** (em mm, importado no CanvasWorkspace); `.fcm` direto só se o SVG se mostrar insuficiente (09/12/2026).                                                                                                                                                                                                                  |
| D3  | A loja sai de `/clientzone/*` para URLs curtas em português (`/adesivos`, `/categorias`, `/artistas`, `/carrinho`, `/checkout`, `/conta`, `/politicas`), com redirect 301 das antigas, antes do go-live (09/12/2026).                                                                                                                                           |
| D4  | A `/` vira a porta da loja (manifesto em uma frase + vitrine); o manifesto completo vai para `/manifesto` (09/12/2026).                                                                                                                                                                                                                                         |
| D5  | Marca d'água da imagem de vitrine: o texto **"@pasterstick"** em diagonal ascendente, repetido sobre toda a imagem, em baixa opacidade, sem atrapalhar a visualização da arte; em todas as imagens de vitrine, gerada no servidor (09/12/2026).                                                                                                                 |
| D6  | Lote de impressão **montado à mão** no sistema, por um checklist das impressões pendentes; o sistema distribui as peças marcadas em quantas folhas forem precisas (o lote pode ter várias páginas), com o **menor desperdício** de papel adesivo possível. Montagem automática fica para depois de medir (09/12/2026).                                          |
| D7  | A folha de impressão atual (área útil, marcas de registro, sangria de 2 mm e margem de segurança de 3 mm) vale como **definitiva** até haver a impressora para o teste da etapa 12: as etapas seguintes não esperam a medição; os números medidos, quando vierem, entram em `/adm/producao/folha` (margens) e nas constantes (sangria, segurança) (15/12/2026). |

## Arquitetura

### Monolito modular

Um único app Next.js organizado em **módulos com fronteiras rígidas** (bounded contexts de DDD), com arquitetura hexagonal (portas e adaptadores) dentro de cada módulo. O objetivo é poder extrair um módulo como serviço no futuro (Strangler Fig) trocando apenas o adapter da fila.

Módulos: `identity`, `catalog`, `pricing`, `cart`, `ordering`, `payment`, `production`, `shipping`, `creator`, `curation`, `payout`, `notification`, `audit`.

Comunicação entre módulos:

1. **Eventos** (assíncrono, preferencial) pela fila transacional;
2. **API pública do módulo** (`src/modules/<nome>/index.ts`), síncrona, só para leitura ou quando a consistência imediata é obrigatória.

Regras invioláveis:

- Nenhum módulo acessa tabelas, entidades ou repositórios de outro.
- `app/` e `worker/` importam apenas `src/modules/*/index.ts` e `src/shared/*`; um módulo não importa o interior de outro (use o alias `@/modules/<nome>`). Dentro do módulo, `application/` não importa `infra/` (depende de portas). Tudo isso é verificado pelo `eslint-plugin-boundaries` em `eslint.config.mjs`.
- `domain/` é TypeScript puro: sem I/O, sem TypeORM, sem Next.js, sem SDK de terceiros.
- Notificações são disparadas **apenas** por handlers de eventos, nunca chamadas diretamente por outro módulo. Única exceção: e-mails de autenticação (link mágico) saem na hora pela porta `Mailer`, porque levam um token secreto que não deve passar pela fila.
- O acesso por papel é checado no `proxy.ts` do Next.js (antigo middleware) **e repetido** nos layouts (`guardArea`) e em cada caso de uso (`authorize`). Toda Server Action valida a sessão por conta própria: o proxy pode não cobrir a rota em que ela roda.

### Estrutura de pastas

```
app/
  (loja)/                       # vitrine (/), manifesto, adesivos, artistas, carrinho, checkout, conta, políticas
  creatorzone/  adm/
  api/webhooks/payment/route.ts # Mercado Pago
  api/webhooks/shipping/route.ts
src/
  modules/<modulo>/
    domain/                     # entidades, value objects, máquinas de estado
    application/                # casos de uso (orquestram domínio + portas)
    infra/                      # EntitySchemas e repositórios TypeORM, adapters externos
    events.ts                   # contratos dos eventos publicados
    index.ts                    # API pública do módulo
  shared/
    db/                         # DataSource, migrations
    events/                     # outbox, EventBus, dispatcher, tipos base
    auth/                       # sessão e RBAC
    money.ts
    crypto.ts                   # cifra de coluna (AES-256-GCM)
    documents.ts  slug.ts       # CPF/CNPJ (inclusive alfanumérico) e slugs
worker/index.ts                 # processo consumidor da fila
tests/e2e/                      # Playwright
```

### Portas externas

| Porta            | Adapter MVP       | Observação                                      |
| ---------------- | ----------------- | ----------------------------------------------- |
| `PaymentGateway` | Mercado Pago      | Webhook assinado, idempotência por `payment_id` |
| `ShippingQuoter` | Melhor Envio      | Cotação no produto/carrinho; etiqueta no `/adm` |
| `Mailer`         | Resend / SES      | Só chamado por handlers de eventos              |
| `FileStorage`    | Cloudflare R2     | Upload direto do navegador com URL assinada     |
| `InvoiceIssuer`  | Manual (registro) | Integração automática pós-MVP                   |

Toda porta tem um **fake em memória** usado nos testes.

## Persistência com TypeORM

- Mapeamento com **`EntitySchema`** em `infra/`, sem decorators: o domínio continua puro e não é preciso configurar decorators no compilador do Next.js. Os repositórios convertem linha ↔ entidade de domínio.
- Um único `DataSource` em `src/shared/db/data-source.ts`, reaproveitado entre recargas no desenvolvimento (singleton em `globalThis`) e usado também pelo worker e pela CLI de migrações. Se o bundler reclamar de dependências opcionais do TypeORM, adicione `typeorm` em `serverExternalPackages` no `next.config.ts`.
- `synchronize: false` **sempre**. Toda mudança de schema é uma migração gerada, revisada e commitada em `src/shared/db/migrations`; nunca edite uma migração já aplicada em `master`.
- Toda migração nova precisa ser **registrada** na lista de `src/shared/db/migrations/index.ts`, e todo `EntitySchema` em `src/shared/db/entities.ts`. As listas são explícitas (sem glob) para funcionar igual no Next.js, no worker, na CLI e nos testes. `entities()` é uma função, lida só ao criar o `DataSource`: os módulos importam o `DataSource`, e uma lista pronta criaria import circular (coberto por `src/shared/db/entities.test.ts`).
- Gere migrações com o `uuidExtension: "pgcrypto"` do `DataSource` (usa `gen_random_uuid()`, sem extensão extra).
- Tabelas do Better Auth (`users`, `sessions`, `accounts`, `verifications`, `two_factors`, `rate_limits`) **não** têm `EntitySchema`: um mapeamento parcial faria o `migration:generate` apagar colunas delas. Mudou a configuração do Better Auth? Rode `npm run auth:schema` e escreva a migração com o SQL. O módulo `identity` acessa `users` por SQL.
- Testes de repositório usam `*.integration.test.ts`, recebem a URL do banco com `inject("databaseUrl")` e rodam as migrações reais.
- Cada módulo registra apenas as próprias tabelas; nada de relações TypeORM (`ManyToOne` etc.) cruzando módulos: referências entre módulos são só IDs.
- **Transações**: o caso de uso abre `dataSource.transaction(async (manager) => …)` e passa o `EntityManager` para os repositórios e para o outbox, para que agregado e evento sejam gravados juntos.
- **Dinheiro** em centavos em coluna `integer` (nunca `float`/`numeric` convertido para `number`). Percentuais em basis points (`integer`).
- **Concorrência otimista** em `orders.version`: a coluna de versão do TypeORM apenas incrementa, não rejeita conflitos. Faça `UPDATE … WHERE id = :id AND version = :version` e trate 0 linhas afetadas como conflito.
- **Fila**: leitura do outbox via QueryBuilder com `setLock("pessimistic_write")` + `setOnLocked("skip_locked")`.
- Arrays em `text[]`, documentos em `jsonb`, IDs em `uuid`.
- Modelo relacional de referência: seção 6.2 do `docs/plano-mvp.md`.

## Pagamentos com Mercado Pago

- O adapter fala com a **API de Orders** (`/v1/orders`) via `fetch` (sem SDK, como o Melhor Envio), só em `src/modules/payment/infra/mercado-pago.ts`: aplicações novas de Checkout Transparente não aceitam a API antiga de `/v1/payments` (401 "Unauthorized use of live credentials"). Cada cobrança é uma order (`ORD…`, guardada como `provider_payment_id`); cartão recusado volta como HTTP 402 com a order em `data`; o resto do sistema conhece só a porta `PaymentGateway`. O Card Payment Brick carrega o SDK JS (`sdk.mercadopago.com/js/v2`) no navegador.
- **Pix** (meio principal): pagamento criado no servidor ao finalizar a compra (ou pelo botão "Pagar com Pix" do pedido), expirando junto com o pedido (30 min); a página do pedido mostra QR Code (gerado no servidor com `uqr`) e "copia e cola". Um Pix pendente é reaproveitado.
- **Cartão**: Card Payment Brick (Checkout Bricks) tokeniza no navegador; o servidor recebe só o token. Dado de cartão nunca passa pelo nosso servidor (escopo PCI SAQ A). Aceita crédito e débito; débito é sempre à vista (`isDebitCard`: `payment_type_id` do Brick ou prefixo `deb` do `payment_method_id`), crédito conforme a regra de `/adm/pagamentos` (só ADMIN, auditada em `payment.parcelamento_alterado`; tabela `payment_settings`, uma linha): até N vezes (1 a 12, padrão 3) e, se definida, sem parcela abaixo da mínima (`installmentsAllowed`: pedido pequeno parcela menos, no mínimo à vista). O máximo aparece na vitrine, no checkout, na `/ajuda` e no Brick do pedido; o servidor confere de novo no `payWithCard`. O cartão é pago na página do pedido, que também serve para tentar de novo após recusa. Contra teste de cartões roubados, no máximo `CARD_ATTEMPTS_PER_ORDER` (5) tentativas por pedido e `CARD_ATTEMPTS_PER_HOUR` (10) por cliente na última hora, recusas incluídas; acima disso só Pix.
- **Boleto**: opcional no MVP; se ativado, expira em 3 dias úteis.
- `external_reference` = ID do pedido; header `X-Idempotency-Key` em toda criação de pagamento e reembolso. Valores em texto com duas casas (`"19.94"`), convertidos para centavos sem `float`.
- **Qualidade da integração** (nota no painel do Mercado Pago, mínimo 73): toda cobrança leva nome e sobrenome, endereço do comprador e de entrega (`payer`, `shipment`), itens (`items`, com o frete como item e o desconto como item negativo: a soma precisa fechar o total, senão os itens não vão; o SKU vai em `external_code`, cortado em 30 caracteres, limite da API), a data de cadastro do cliente (`additional_info` com a chave plana `"payer.registration_date"`: a API de Orders recusa o objeto aninhado), `statement_descriptor` no cartão e o **Device ID** no header `X-meli-session-id`. O Device ID vem do `security.js` do Mercado Pago (`window.MP_DEVICE_SESSION_ID`), carregado só com o gateway real no checkout e na página do pedido; o SDK do Brick sozinho não o gera. CPF e celular são pedidos no checkout e vão em `payer.identification` e `payer.phone` (no cartão, o CPF do titular vindo do Brick vale sobre o do checkout). O antifraude pode recusar até o Pix (`high_risk`, HTTP 402): o pagamento fica RECUSADO e a página do pedido explica e deixa gerar de novo ou pagar com cartão.
- Valor sempre recalculado no servidor a partir do pedido; o cliente envia apenas `variantId` e quantidade. No checkout o cliente envia também o total que viu: se o servidor calcular outro, o pedido não é criado e o resumo é atualizado.
- **Webhook** (`/api/webhooks/payment`, configurado no painel com o evento **Order**; o evento Pagamentos legado é ignorado com 200): validar o header `x-signature` (HMAC-SHA256 com a chave secreta do painel sobre `id`, `x-request-id` e `ts`), rejeitar `ts` antigo (replay), **consultar a order na API** antes de mudar status (a API é a fonte da verdade, não o corpo do webhook), processar de forma idempotente por `provider_payment_id`, responder 200 rápido e deixar o resto para eventos.
- Mapeamento (status da order): `processed` → `pagamento.aprovado`; `failed`/`canceled`/`expired` → `pagamento.recusado`; `refunded`/`charged_back` → `pagamento.reembolsado` (só de um pagamento APROVADO). Todo pagamento novo publica `pagamento.criado`.
- Aprovado um pagamento, o handler `payment.cancelar_pendentes` cancela no Mercado Pago (`POST /v1/orders/{id}/cancel`; 409 = já cancelada, vale a consulta) as outras cobranças pendentes do pedido, para o Pix gerado antes do cartão não ser pago em dobro.
- Pagamento aprovado para pedido que não aceita mais (expirado, ou segundo pagamento do mesmo pedido) ou com valor diferente do total do pedido falha no handler do `ordering` e fica na **dead letter** para a equipe reembolsar.
- **Reembolso** (só pela saga do cancelamento, ver [Cancelamento e reembolso](#cancelamento-e-reembolso)): `POST /v1/orders/{id}/refund` sem corpo (total), `X-Idempotency-Key: refund-<order>`. A resposta traz só um resumo e o 409 (`order_already_refunded`, reembolso em andamento) não traz a order: nos dois casos vale a consulta `GET /v1/orders/{id}` (gravado no sandbox, `fixtures/order-refund-201.json` e `order-card-refunded.json`). O motivo fica no histórico do pedido.
- Sem `MP_ACCESS_TOKEN` (desenvolvimento) ou com `PAYMENT_GATEWAY=simulado` (E2E), o gateway é o **simulado** em memória do processo Next.js: Pix com botão "Simular Pix pago" e cartão de teste (aprovado/recusado) na página do pedido. Em produção o token é obrigatório, e `PAYMENT_GATEWAY=simulado` com `VERCEL_ENV=production` derruba a aplicação (o "Simular Pix pago" daria pedido de graça). Variáveis: `MP_ACCESS_TOKEN`, `NEXT_PUBLIC_MP_PUBLIC_KEY`, `MP_WEBHOOK_SECRET`.
- **Sandbox**: credenciais de produção (ativadas) da conta **vendedora de teste**; cartões de teste do Mercado Pago (Visa `4235 6477 2802 5682`, titular `APRO` aprova, `OTHE` recusa, `FUND` sem saldo). O Pix do sandbox gera QR Code; a confirmação dele é coberta pelo gateway simulado. No Codespaces, deixe a porta 3000 pública e aponte o webhook para `https://<codespace>-3000.app.github.dev/api/webhooks/payment`.

## Fila de eventos (Transactional Outbox)

1. O caso de uso altera o agregado **e** insere o evento em `outbox_events` na **mesma transação**.
2. O worker lê eventos pendentes com `SKIP LOCKED` (vários workers sem duplicar), entrega aos handlers e marca `processed_at`.
3. Falha → retry com backoff exponencial; após N tentativas (10) vai para **dead letter**, em `/adm/fila` (só ADMIN): **reprocessar** (volta à fila com as tentativas zeradas; handlers já concluídos não repetem, por `processed_events`) ou **encerrar sem reprocessar** com o que foi feito (ganha `processed_at`; ex.: reembolso feito no painel). As duas ações são auditadas (`fila.evento_reprocessado`, `fila.evento_descartado`).
4. Entrega é _at-least-once_: todo handler é **idempotente** (`processed_events` com chave `event_id + handler`).
5. Interface `EventBus` em `src/shared/events`, para trocar por RabbitMQ/SQS/Kafka sem mexer no domínio.

Contrato: `{ id (UUID), type, version, occurredAt, aggregateId, payload }`. Eventos são **versionados**: mudar payload exige nova versão, sem quebrar a anterior.

| Evento                   | Publicado por | Consumidores                                                                                           |
| ------------------------ | ------------- | ------------------------------------------------------------------------------------------------------ |
| `usuario.cadastrado`     | identity      | notification                                                                                           |
| `usuario.anonimizado`    | identity      | cart (apaga o carrinho), ordering (tira o e-mail, o CPF e o celular dos pedidos)                       |
| `pedido.criado`          | ordering      | (nenhum ainda; a cobrança é gerada na hora, ver abaixo)                                                |
| `pagamento.criado`       | payment       | ordering (→ AGUARDANDO_PAGAMENTO)                                                                      |
| `pagamento.aprovado`     | payment       | ordering (→ PAGO), payment (cancela cobranças pendentes)                                               |
| `pagamento.recusado`     | payment       | ordering, notification (cartão recusado)                                                               |
| `pagamento.reembolsado`  | payment       | ordering (PAGO/FATURADO → REEMBOLSADO se o reembolso veio de fora)                                     |
| `pedido.pago`            | ordering      | pricing (grava o uso do cupom)                                                                         |
| `pedido.faturado`        | ordering      | **production** (cria print_jobs), payout (crédito pendente). v2 traz o `format` do item; v1 = QUADRADO |
| `pedido.status_alterado` | ordering      | notification (toda mudança), payout (ENTREGUE inicia o prazo; REEMBOLSADO estorna)                     |
| `impressao.iniciada`     | production    | ordering (FATURADO → EM_PRODUCAO)                                                                      |
| `impressao.concluida`    | production    | ordering (→ PRONTO_PARA_ENVIO quando todos concluírem)                                                 |
| `lote.montado`           | production    | production (gera o PDF de impressão e os arquivos de corte do lote)                                    |
| `pedido.enviado`         | shipping      | ordering (→ ENVIADO), notification (e-mail com rastreio)                                               |
| `pedido.cancelado`       | ordering      | payment (reembolso), production (tira da fila), pricing (libera o cupom), payout (estorno)             |
| `arte.enviada`           | curation      | notification (equipe: contas ADMIN; ações da curadoria vão direto para `audit_logs`)                   |
| `arte.status_alterado`   | curation      | notification (artista)                                                                                 |
| `arte.aprovada`          | curation      | catalog (cria produto em rascunho ligado ao artista)                                                   |
| `arte.da_casa_enviada`   | curation      | curation (gera os derivados da arte do produto da casa)                                                |
| `produto.publicado`      | catalog       | curation (arte → PUBLICADA)                                                                            |
| `produto.despublicado`   | catalog       | curation (arte → DESPUBLICADA)                                                                         |

O fluxo de compra é uma **saga coreografada**: cada passo reage ao evento anterior e tem compensação (cancelamento → reembolso → estorno de comissão). A cobrança é criada **na hora**, pela Server Action (`placeOrder` e depois `payWithPix`/`payWithCard`, APIs públicas): o QR Code e a resposta do cartão não podem esperar o worker. O pagamento publica `pagamento.criado`, e o pedido vira AGUARDANDO_PAGAMENTO pelo evento. O e-mail de "pagamento confirmado" sai do `pedido.status_alterado` (não do `pedido.pago`), para não duplicar.

## Regras de negócio

### Catálogo e preço

- **Produto** = uma arte publicada. **Variante** = tamanho × material, com SKU e preço próprios.
- Produção sob demanda: sem estoque de produto acabado. Disponível = produto publicado + variante ativa.
- O item do pedido grava **snapshot** (nome, variante, preço unitário, comissão do artista); o endereço de entrega também é snapshot.
- Desconto progressivo por quantidade total de adesivos no carrinho, com faixas configuráveis no `/adm/descontos` (iniciais: 10+ un. 10%, 20+ un. 15%); vale a maior faixa atingida, até 90%.
- Cupom: percentual ou fixo, validade (datas no horário de Brasília, último dia inclusive), limite total e por cliente, subtotal mínimo. No máximo um por pedido; código normalizado em maiúsculas. Acúmulo configurável **por cupom**: se acumula, incide sobre o valor já com o progressivo; se não, vale o maior dos dois descontos. Os usos (`coupon_redemptions`) são gravados quando o pedido é pago (`pedido.pago`); o limite por cliente só é checado com o cliente logado.
- O desconto total é rateado entre as linhas com `allocate` (sem perder centavos), base do snapshot do item no pedido.
- Selos "Novo" (publicado há menos de N dias) e "Mais Vendido" (top N em 30 dias) são **calculados**, nunca marcados à mão. O ranking de vendas chega pela porta `SalesRanking` do `catalog`, cujo adapter lê `topSellingProductIds` do `ordering` (quantidade em pedidos pagos); sem vendas, a seção "Mais vendidos" fica oculta.
- Status do produto: `RASCUNHO → PUBLICADO ⇄ DESPUBLICADO`. Publicar exige ao menos uma variante ativa; `published_at` guarda a primeira publicação (base do selo "Novo").
- Formato (`products.format`, `src/shared/sticker-format.ts`): o tamanho da variante (`5x5`, `8x8`, `12x12`, código do SKU) é o **lado maior**; as medidas reais vêm de `variantDimensions`/`describeVariant` ("6 × 8 cm", "⌀ 12 cm") e aparecem no produto, carrinho, checkout, pedido e quadro de produção. Filtros e grade de preços mostram só o lado maior ("8 cm"). O item do pedido e o `print_job` gravam o formato (snapshot; os anteriores ficam QUADRADO).
- Slug e SKU (`PS-<SLUG>-<TAMANHO>-<MATERIAL>`) são definidos na criação e não mudam ao renomear. Variantes nunca são apagadas: as retiradas ficam inativas com o último preço.
- Imagem do produto: endereço `https://` (ou caminho do site) da imagem de vitrine (mockup), informado no `/adm`; sem imagem, a loja mostra um selo com a inicial. No produto de artista, nasce como `/imagens/artes/<artworkId>`: a vitrine gerada do envio (WebP com a linha de corte e a marca d'água "@pasterstick", D5), servida por `app/imagens/artes/[id]/route.ts` só com a arte APROVADA ou PUBLICADA (`getArtworkShowcase`); a equipe pode trocar pelo mockup. O produto da casa ganha a mesma vitrine ao receber a arte no `/adm/catalogo` (ver Arte da casa em [Curadoria](#curadoria-de-artes)). O arquivo de impressão (privado, em resolução de impressão) nunca vai para a loja. A vitrine gerada (`/imagens/artes/<id>`, 1200 px) passa pelo otimizador do `next/image` (`images.localPatterns`, sem query string), reduzida ao tamanho exibido (36 KB no card em vez de 96 KB); URLs externas seguem sem otimização. O `sizes` de `ProductArt` é em px fixos (card 240 px, produto 380 px): com media query, o parser do Chrome no celular às vezes a avaliava antes do viewport e baixava a de 1920 px.
- Produto de artista (`products.artist_id`, `artwork_id` único): nasce do `arte.aprovada` no worker (`catalog.cria_produto_da_arte`, idempotente pela arte), em RASCUNHO, com nome, descrição, formato e as variantes e preços da curadoria; auditado como Sistema, já com a imagem de vitrine gerada da arte se ela existir (`artworkShowcaseUrl` do curation; o PDF não gera). A equipe completa a categoria (e a imagem, no PDF) no `/adm/catalogo` e publica. Publicar e despublicar qualquer produto publica `produto.publicado`/`produto.despublicado` v1 (com `artworkId`, nulo nos produtos da casa); a arte acompanha (`curation.arte_publicada`/`arte_despublicada`, ator SISTEMA) e o artista recebe e-mail. Em "Minhas artes", a arte publicada leva à página do produto na loja.
- A loja só lista categorias com produto publicado; o `/adm/catalogo` (só `ADMIN`) mostra todas.
- Invariantes: total nunca negativo; desconto nunca maior que o subtotal; total = itens − descontos + frete (testes de propriedade em `pricing/domain/price.test.ts`).

### Carrinho e frete

- O carrinho guarda só **SKU e quantidade** (`cart_items`); preço, nome e disponibilidade vêm sempre do catálogo (`getVariantsBySku`) e o total do `pricing`, no servidor. Item que saiu da loja fica visível como indisponível e fora do total. Limites: 999 un. por item, 50 itens.
- Carrinho anônimo: id no cookie `ps_cart` (HttpOnly, SameSite=Lax, 60 dias). Logado, vale o carrinho da conta (um por cliente); o anônimo do cookie é **mesclado na primeira leitura logada** (soma quantidades, respeita limites), qualquer que seja a forma de login. Sem login, o cookie nunca abre o carrinho de uma conta. A linha do carrinho é travada (`FOR UPDATE`) em cada alteração.
- O cookie só é gravado em Server Actions; o último CEP usado fica em `ps_cep` para preencher produto e carrinho.
- Frete: porta `ShippingQuoter` no módulo `shipping`. Pacote = envelope de 20 × 16 cm; altura 2 cm + 1 cm a cada 100 adesivos; peso 40 g + 3 g por adesivo; seguro = valor dos itens. Serviços: PAC (id 1) e SEDEX (id 2) do Melhor Envio (`POST /api/v2/me/shipment/calculate`, preço `custom_price`, prazo `custom_delivery_range.max`).
- Frete grátis: a partir de um valor configurável no `/adm/frete` (itens já com desconto), zera o serviço mais barato. Sem CEP de origem configurado a loja não cota frete.
- Sem `MELHOR_ENVIO_TOKEN` (desenvolvimento) ou com `SHIPPING_QUOTER=tabela` (E2E e medições), a cotação usa uma tabela local por distância entre regiões do CEP. Em produção o token é obrigatório.
- Os adapters entre módulos chamam a API pública embrulhada em função (`(x) => fn(x)`), não por referência: os módulos se carregam em ciclo (registro de entidades; `audit` ↔ `identity`), e em ESM (bundle do Next.js) ler a exportação de um módulo ainda carregando lança `ReferenceError`. Vale também para o `recordAuditLog`. `src/shared/db/entities.test.ts` carrega cada módulo primeiro em CommonJS e em ESM.

### Ciclo de vida do pedido

Máquina de estados explícita no domínio. Toda transição é validada, gravada em `order_status_history`, publica evento e **gera notificação ao cliente**.

```
                   ┌──────────────► CANCELADO ◄──────────────┐
                   │                                         │
CRIADO ──► AGUARDANDO_PAGAMENTO ──► PAGO ──► FATURADO ──► EM_PRODUCAO ──► PRONTO_PARA_ENVIO ──► ENVIADO ──► ENTREGUE
                   │                  │
                   └──► EXPIRADO      └──► REEMBOLSADO
```

| Transição                       | Quem dispara                               | Regra                                                   |
| ------------------------------- | ------------------------------------------ | ------------------------------------------------------- |
| CRIADO → AGUARDANDO_PAGAMENTO   | Sistema, ao gerar cobrança                 | Total recalculado no servidor                           |
| AGUARDANDO_PAGAMENTO → PAGO     | Webhook verificado                         | Idempotente pelo ID do pagamento                        |
| AGUARDANDO_PAGAMENTO → EXPIRADO | Job agendado (worker, a cada 1 min)        | Pix 30 min + 5 min de folga; também CRIADO sem cobrança |
| PAGO → FATURADO                 | Admin (registro de NF-e)                   | Só aqui o pedido vira **pedido de impressão**           |
| FATURADO → EM_PRODUCAO          | Equipe (quadro de produção)                | Primeiro item do pedido vai para IMPRIMINDO             |
| EM_PRODUCAO → PRONTO_PARA_ENVIO | Sistema/Admin                              | Todos os `print_jobs` concluídos                        |
| PRONTO_PARA_ENVIO → ENVIADO     | Equipe (expedição, `pedido.enviado`)       | Exige código de rastreio                                |
| ENVIADO → ENTREGUE              | Equipe (webhook da transportadora pós-MVP) | Confirmação na tela, com a `version` vista              |
| \* → CANCELADO                  | Cliente ou equipe                          | Até FATURADO e sem item impresso; se pago, reembolsa    |
| PAGO/FATURADO → REEMBOLSADO     | Sistema (`pagamento.reembolsado`)          | Reembolso feito fora (painel) ou chargeback             |

- Número do pedido visível ao cliente: `#1001`, `#1002`… (sequência de `orders.number`). Itens gravam o desconto rateado (`discount_cents`) e o valor líquido (`total_cents`, base da comissão); `artist_id`/`commission_bps` são o artista do produto e a comissão do perfil dele **no momento da venda** (N2; porta `ArtistsPort`: `getProductArtists` do catalog + `getArtistCommissions` do creator), nulos nos produtos da casa.
- O checkout exige o carrinho sem itens indisponíveis, frete calculado e o CEP do endereço igual ao do frete. Pede também o **CPF e o celular de quem compra** (`buyer`, conferidos no `ordering`: dígitos verificadores do CPF e telefone com DDD, `normalizePhone` de `src/shared/documents.ts`), preenchidos na compra seguinte com os do último pedido (`getLastBuyerContact`). O CPF fica cifrado em `orders.buyer_document_enc` (AES-256-GCM, dado associado com o id do pedido, gerado no código); o telefone em `buyer_phone`. O `/adm/pedidos/[id]` mostra o celular (link para ligar) e o CPF mascarado; a exportação LGPD sai com os dois mascarados. O formulário envia sem o reset automático do React: recusado no servidor, o cliente não perde o que digitou. Criado o pedido, o carrinho é esvaziado e o cupom sai dele.
- **Idempotência do checkout**: o formulário leva uma `checkoutKey` (UUID gerado ao renderizar o checkout), única por cliente em `orders` (`UQ_orders_checkout_key`, `INSERT … ON CONFLICT DO NOTHING`). Reenvio (duplo clique, duas abas, retry do navegador) devolve o pedido já criado, sem tocar no carrinho; se a criação falhar porque um envio concorrente com a mesma chave venceu, vale o pedido dele.
- `/adm/pedidos`: ADMIN e OPERADOR_PRODUCAO leem (lista com busca por `#número`, nome ou e-mail e atalhos por status); transições só pela equipe com permissão, com confirmação na tela e a `version` que a pessoa viu (mudou no meio do caminho = recusa, sem gravar). Toda transição feita pela equipe grava o autor no histórico e em `audit_logs`.
- NF-e (PAGO → FATURADO, só ADMIN): número + chave de acesso conferidos no adapter manual (44 dígitos, modelo 55, dígito verificador módulo 11, número igual ao da chave), uma nota por pedido. Publica `pedido.faturado` com os itens (base dos `print_jobs` e da comissão).
- O cliente só lê os próprios pedidos e pagamentos (`getCustomerOrder`, `listOrderPayments`): pedido de outro cliente é tratado como inexistente (404).

### Cancelamento e reembolso

- N10: cancelamento livre enquanto o pedido está em CRIADO, AGUARDANDO_PAGAMENTO, PAGO ou FATURADO **e** nenhum item saiu da fila de impressão (`hasPrintingStarted` do `production`: etapa diferente de NA_FILA ou falha registrada). Depois disso, só por defeito (atendimento, pós-MVP).
- Cliente: botão "Cancelar pedido" na página do pedido (só o próprio pedido; o motivo é "Cancelado pelo cliente."). Equipe (ADMIN e OPERADOR_PRODUCAO): em `/adm/pedidos/[id]`, com motivo de 3 a 300 caracteres e auditoria (`ordering.pedido_cancelado`). Os dois com confirmação e a `version` vista.
- O caso de uso grava CANCELADO e publica `pedido.cancelado` na mesma transação; a saga compensa: `payment.compensar_cancelamento` reembolsa o pagamento aprovado e cancela as cobranças abertas (idempotente: só age no que está APROVADO ou PENDENTE); `production.cancelar_impressoes` marca `canceled_at` nos itens não concluídos (saem do quadro e não se movem mais; histórico com `CANCELADO`); `pricing.libera_uso_cupom` marca `released_at` no uso do cupom (upsert: vale mesmo se chegar antes do `pedido.pago`), que deixa de contar nos limites.
- Pix pago enquanto o cliente cancelava: o `pagamento.aprovado` encontra o pedido CANCELADO, o `ordering` ignora e o `payment.cancelar_pendentes` reembolsa sozinho.
- O pedido cancelado fica CANCELADO (o reembolso aparece nos pagamentos). REEMBOLSADO é só para devolução feita fora do sistema (painel do Mercado Pago ou chargeback) com o pedido em PAGO/FATURADO; depois da impressão, vai para a dead letter para a equipe decidir.
- Pedido FATURADO cancelado: a NF-e precisa ser cancelada na Sefaz (até 24 h) ou ter nota de devolução; a confirmação na tela avisa. O estorno da comissão sai pelo `payout` (ver [Comissão e repasse](#comissão-e-repasse)).

### Produção

- `print_job` só nasce do evento `pedido.faturado` (um por item, único por pedido + posição: reentrega não duplica).
- Etapas: `NA_FILA → IMPRIMINDO → CORTE_E_ACABAMENTO → CONFERENCIA → CONCLUIDO`; `FALHA` volta para `NA_FILA` com motivo (mede desperdício).
- Quadro filtrável por material/tamanho (impressão em lote). Só a empresa move etapas; clientes e artistas apenas visualizam.
- `/adm/producao` (ADMIN e OPERADOR_PRODUCAO): avança uma etapa por vez, sem pular a conferência; falha só em IMPRIMINDO, CORTE_E_ACABAMENTO ou CONFERENCIA, com motivo (3 a 300 caracteres), e conta em `failure_count`. Toda mudança vai para `print_job_history` e `audit_logs`, com a `version` vista no quadro. Concluídos ficam no quadro por 24 h.
- **Lotes de impressão** (D6, `/adm/producao/lotes`, ADMIN e OPERADOR_PRODUCAO): checklist das impressões pendentes (NA_FILA, fora de lote, mais antigas primeiro, filtro por material e tamanho); cada item diz se pode entrar (precisa do arquivo de impressão PNG da arte: produto da casa, arte em PDF ou contorno sem corte ficam de fora, com o motivo). Os marcados vão para a **prévia** (`/adm/producao/lotes/novo`, nada gravado): um material por lote, até 100 itens e 500 adesivos; cada unidade é uma peça (com a sangria; no contorno, a caixa do corte reduzida ao tamanho), distribuída por `layoutSheets` (`production/domain/nesting.ts`: MaxRects em várias folhas, rotação de 90°, maiores primeiro, nunca pior que a distribuição ingênua em prateleiras), com o aproveitamento de cada folha (no contorno, pela área do corte) e os pendentes do mesmo material que cabem inteiros na última. Área útil da A4: margens e espaço entre peças em `/adm/producao/folha` (só ADMIN, auditado em `production.folha_alterada`; tabela `production_settings`, `assertSheetMargins` em `domain/batch.ts`: passos de 0,5 mm, fora das marcas de registro, do cabeçalho e da régua, até 40 mm para caber o adesivo de 12 cm), com o desenho da área e quantos adesivos de 5, 8 e 12 cm cabem por folha. Padrão (`DEFAULT_SHEET_MARGINS`, definitivo por D7 até a medição): 174 × 260 mm, 4 mm entre peças, 12 adesivos de 5 cm, 6 de 8 cm ou 2 de 12 cm por folha. Vale para os próximos lotes: cada lote grava as margens com que foi montado (`print_batches.margins`; os antigos, nulos, são os do padrão). As marcas de registro ficam fixas (padrão da ScanNCut).
- **Encaixe pela forma** (contorno, `domain/shape-nesting.ts`): com peças de contorno, o lote também é montado pela linha de corte, não pela caixa, com giros de 90° em 90° (`rotated` + `flipped` na posição gravada). A folha vira uma grade de 0,5 mm em bits; cada peça marca as células que o corte toca e cresce `gap/2 + 1,42 × 0,5 mm`, então duas peças sem célula em comum ficam a pelo menos 4 mm (teste de propriedade com a distância real entre os polígonos). Vale o que usar menos folhas (no empate, a forma). Ex.: estrela de 8 cm, 7 por folha (6 pela caixa); de 12 cm, 3 (2). A prévia e o mapa desenham a linha de corte; o PDF gira a arte pela mesma conta do arquivo de corte (`toSheet`). Tempo: 0,4 s para 100 peças de 10 formas, 1,1 s no limite de 500.
- "Montar lote" grava `print_batches` (número sequencial, folhas em `jsonb`, posições em mm na A4), põe os itens no lote (`print_jobs.batch_id`, travados com `FOR UPDATE`), audita (`production.lote_montado`) e publica `lote.montado`; o worker (`production.gera_arquivos_lote`, idempotente) gera em `lotes/<id>/` o **PDF de impressão** (uma página por folha, em tamanho real, montado sem biblioteca em `infra/pdf.ts`: artes reduzidas a 300 dpi do tamanho usado, marcas de registro, cabeçalho "Lote #n · material · folha k/n" e régua de 50 mm) e um **arquivo de corte** SVG por folha (marcas e linhas de corte em mm, mesma origem, D2). A tela do lote (`/adm/producao/lotes/[id]`) imprime o PDF num iframe da mesma origem (rota `arquivos/[nome]`, só equipe; única rota com `frame-ancestors 'self'`), baixa os cortes e mostra a ficha (material, laminação, configuração da impressora e da ScanNCut por mídia em `MEDIA_SETTINGS`, provisória) e o mapa de cada folha (peça → pedido, adesivo e unidade).
- Estados do lote: `MONTADO → IMPRESSO → LAMINADO → CORTADO → CONFERIDO`, com confirmação e a `version` vista; cada passo leva os itens do lote a IMPRIMINDO, CORTE_E_ACABAMENTO, CONFERENCIA e CONCLUIDO na mesma transação, com os eventos `impressao.iniciada`/`impressao.concluida` e auditoria (`production.lote_avancado`). Item de lote não anda sozinho no quadro (mostra "No lote #n"); falha numa peça (pelo quadro) devolve só aquele item à fila, fora do lote, para o próximo. Itens cancelados ficam no lote, mas não se movem.
- Ligação com o pedido: o primeiro item que vai para IMPRIMINDO publica `impressao.iniciada` (FATURADO → EM_PRODUCAO); o último CONCLUIDO publica `impressao.concluida` com `orderCompleted` (os itens do pedido são travados com `FOR UPDATE`, então só o último vê todos concluídos) e o pedido vai a PRONTO_PARA_ENVIO. O handler aceita os eventos fora de ordem.

### Expedição

- Módulo `shipping`, tabela `shipments` (uma por pedido). Só pedido PRONTO_PARA_ENVIO é despachado, na página do pedido em `/adm/pedidos/[id]`.
- **Etiqueta pelo sistema** (só ADMIN, porta `ShippingLabeler`, adapter Melhor Envio): carrinho (`/cart`, com a chave da NF-e, remetente CNPJ e destinatário CPF digitado na hora, que não é guardado) → pagamento com o saldo da carteira (`/shipment/checkout`) → geração → link de impressão. Cada passo é gravado assim que acontece; a nova tentativa consulta `GET /orders/{id}` (no sandbox o `/shipment/tracking` fica para trás: `pending` e sem rastreio com a etiqueta já paga) e continua de onde parou, **sem pagar duas vezes**. Uma trava (`locked_until`, 2 min) impede duas compras simultâneas. Carrinho vencido ou etiqueta cancelada no Melhor Envio recomeça a compra.
- **Etiqueta comprada fora**: a equipe digita o código de rastreio (obrigatório). Com etiqueta do sistema, o código vazio usa o rastreio do Melhor Envio.
- "Marcar como enviado" (ADMIN e OPERADOR_PRODUCAO) é um `UPDATE` condicional (dois cliques = um envio) que publica `pedido.enviado`: o pedido vai a ENVIADO com o `tracking_code` e o cliente recebe o e-mail com o rastreio (o e-mail genérico de status não sai para ENVIADO). ENTREGUE é confirmado pela equipe.
- Remetente (nome, CNPJ, IE, contato, endereço) em `/adm/frete`, junto com o CEP de origem; sem ele a compra fica bloqueada.
- Ambientes: sem token ou com `SHIPPING_QUOTER=tabela`, etiqueta **simulada** (R$ 12,34, rastreio `SM…BR`; proibida em produção). Token com URL do sandbox: compra no sandbox (saldo fictício). URL de produção: só compra com `VERCEL_ENV=production`; fora dele a compra é bloqueada e só o rastreio manual funciona. A confirmação na tela diz em qual dos modos a compra vai acontecer.

### Curadoria de artes

```
RASCUNHO ──► ENVIADA ──► EM_REVISAO ──► APROVADA ──► PUBLICADA ──► DESPUBLICADA
                              │  ▲
                              ▼  │
                     AJUSTES_SOLICITADOS ──► REJEITADA
```

- Upload validado: PNG/PDF/SVG, até 50 MB, resolução mínima de 300 dpi no maior tamanho oferecido, tipo verificado pelo conteúdo (magic bytes).
- **Formato e proporção** (N6): o produto escolhe um formato e o tamanho vale para o lado maior.

  | Formato                          | Medidas (5 · 8 · 12 cm)           | Proporção da arte               |
  | -------------------------------- | --------------------------------- | ------------------------------- |
  | Quadrado                         | 5×5 · 8×8 · 12×12                 | 1:1                             |
  | Retangular (retrato ou paisagem) | 3,75×5 · 6×8 · 9×12               | 3:4 ou 4:3                      |
  | Redondo                          | ⌀5 · ⌀8 · ⌀12                     | 1:1, corte circular             |
  | Contorno (D1)                    | 5 · 8 · 12 no lado maior do corte | moldura 1:1, fundo transparente |

  A arte é um arquivo-mestre na proporção do formato (tolerância de 1%) **mais a sangria** (2 mm por lado), com 300 dpi no maior tamanho: ex. 1465×1465 px no quadrado de 12 cm e 1110×1465 px no 9×12. No PNG e no SVG o artista **enquadra** a arte no editor (`FramingEditor`, canvas sem biblioteca: arrastar, zoom pela roda, pinça ou teclado, girar 90°; guias de corte, sangria e margem de segurança `SAFETY_MM`, definitiva por D7; resolução efetiva em dpi, em vermelho abaixo de 300; prévia recortada por material e tamanho): o original é guardado e o envio leva só o recorte (`framing` em `artwork_submissions`: x, y, largura e altura na imagem já girada, em pixels do PNG ou unidades do viewBox do SVG, e a rotação), conferido por `framingProblem` (`src/shared/framing.ts`, a mesma regra no navegador e no servidor): dentro da imagem, na proporção da arte-mestre e, no PNG, com 300 dpi no maior tamanho. O PDF não passa pelo editor e continua precisando vir inteiro na proporção, com `framing` nulo (vale o arquivo inteiro, como nos envios antigos).

  **Contorno** (D1, `CONTORNO`): PNG com transparência (tipo de cor com alfa ou chunk `tRNS`, lidos por `pngInfo`) ou SVG; PDF e PNG opaco são recusados no envio. A moldura do editor é quadrada; o corte é traçado pela transparência (`src/shared/contour.ts`, TypeScript puro: máscara do alfa, borda por distância euclidiana exata com fechamento de 1 mm que tapa frestas, contorno externo pelas bordas dos pixels, Douglas-Peucker conferido contra autointerseção; partes que continuam separadas viram uma peça pelo fecho convexo), com a borda branca de 2 a 3 mm (`OUTLINE_MM`, `framing.outlineMm`, controle no editor). O editor traça a prévia com o mesmo código numa moldura reduzida e mede a resolução pela caixa do corte (só aviso: o servidor não decodifica a imagem no envio). No worker, o lado maior da caixa do corte vira 12 cm: o arquivo de impressão é a arte em 300 dpi com fundo transparente e 2 mm de folga, e o arquivo de corte (`corte.svg`, `cut_key`) é o contorno em mm na mesma origem; a vitrine mostra o adesivo branco recortado. As medidas mostram "8 cm no lado maior".

- Folha de impressão: só A4 (a impressora atual não imprime A3). A área útil e o espaço entre adesivos estão em `SHEET` ([Produção](#produção)), definitivos por D7 até o teste do equipamento (etapa 12); o aproveitamento de cada folha é calculado pelo montador do lote.
- O artista declara autoria humana e aceita a licença (versão registrada) antes de ENVIADA. A curadoria pode recusar por suspeita de geração automatizada, plágio, violação de marca ou conteúdo proibido.
- Quem move cada transição (`curation/domain/artwork.ts`): o **artista** envia (RASCUNHO → ENVIADA, criadas juntas no primeiro envio) e reenvia após ajustes (AJUSTES_SOLICITADOS → EM_REVISAO); a **curadoria** revisa, aprova, pede ajustes ou rejeita (ajustes e rejeição exigem comentário de 3 a 1000 caracteres); o **sistema** publica e despublica junto com o produto (PUBLICADA ⇄ DESPUBLICADA). REJEITADA é final.
- Cada envio é uma linha em `artwork_submissions` (arquivo, licença `ARTWORK_LICENSE_VERSION` e data da declaração de autoria); arquivos antigos ficam guardados. A chave do arquivo é única: o mesmo envio repetido (duplo clique) devolve a arte já criada. O reenvio leva a `version` vista na tela (concorrência otimista) e mantém o formato da arte.
- **Derivados** (`curation/application/derivatives.ts`, handler `curation.gera_derivados` no `arte.enviada`, idempotente pelo envio): o worker lê o original, aplica o `framing` (gira, recorta) com `sharp` (`infra/sharp-renderer.ts`, carregado só no worker; SVG renderizado na densidade que dá a resolução exata) e grava em `derivados/<id do envio>/`: `impressao.png` (arte-mestre em 300 dpi, com a sangria, privado) e `vitrine.webp` (1200 px no lado maior, linha de corte e marca d'água). PDF não é rasterizado: o arquivo de impressão é o próprio PDF, sem vitrine. Chaves e data em `artwork_submissions` (`print_key`, `showcase_key`, `derived_at`); a curadoria vê a vitrine e baixa o arquivo de impressão. A marca d'água é texto SVG renderizado pela libvips: o servidor do worker precisa de uma fonte sans-serif instalada (fontconfig), senão o texto some.
- **Arte da casa** (produto sem artista, `/adm/catalogo/[id]`, só ADMIN): o mesmo editor (`FramingEditor`, com a prévia do corte no contorno) e a mesma conferência do envio do artista (`requestHouseArtUpload`, pasta `casa/`; `attachHouseArt` do catalog chama `submitHouseArt` do curation). A arte nasce APROVADA com `artist_id` nulo, fora da curadoria (filas, contagens e `/adm/curadoria/[id]` a ignoram; publicar o produto não a move nem manda e-mail), e liga ao produto por `artwork_id`; trocar o arquivo é um envio a mais na mesma arte. Publica `arte.da_casa_enviada` (só o worker reage, `curation.gera_derivados_casa`): os mesmos derivados, a vitrine pode virar a imagem do produto (opção no envio) e o arquivo de impressão leva o produto aos lotes. Mudar o formato do produto tira a arte (e a imagem gerada dela). Auditado em `catalog.arte_da_casa_enviada`.
- `/creatorzone/artes` ("Minhas artes"): status, último comentário da curadoria, prévia (URL assinada de 5 min; PDF vira download), histórico e envios. Arte de outra pessoa é tratada como inexistente (404). Toda mudança publica `arte.status_alterado` (e-mail ao artista); envio e reenvio publicam `arte.enviada` (e-mail às contas ADMIN, `listUsersWithRole` do identity).
- `/adm/curadoria` (só ADMIN com 2FA, `curation/domain/review.ts`): filas "Para revisar" (ENVIADA e EM_REVISAO, mais antigas primeiro), "Aguardando ajustes", "Aprovadas" e "Rejeitadas". Na arte: prévia, download de cada envio, arte-mestre esperada e histórico. A pessoa **inicia a revisão** (ENVIADA → EM_REVISAO) e então aprova, pede ajustes ou rejeita, sempre com confirmação e a `version` vista. Aprovar exige o **checklist** inteiro (arquivo de impressão, sem indício de IA, originalidade, conteúdo permitido) e o preço de ao menos uma variante (tamanho × material do catálogo, R$ 0,01 a R$ 1.000,00), guardados em `artworks.approval` (jsonb). Rejeição tem motivo fixo (`REJECTION_REASONS`, gravado em `artwork_status_history.reason` para medir por que as artes não entram) mais a explicação ao artista; o comentário que ele lê é "motivo. explicação".
- Toda ação da curadoria grava `audit_logs` (`curation.revisao_iniciada`, `curation.arte_aprovada`, `curation.ajustes_solicitados`, `curation.arte_rejeitada`) e publica `arte.status_alterado` (o e-mail do artista vem do `identity`). A aprovação publica também `arte.aprovada` v1 com título, descrição, formato, arquivo aprovado e variantes com preço; a publicação cria o `Product` ligado ao artista. Toda transição notifica o artista com o comentário.

### Comissão e repasse

- Módulo `payout`, extrato em `ledger_entries` (**somente INSERT**, trigger na migração, como `payouts`). Cada lançamento diz quanto mexe no saldo pendente e no disponível (`pending_cents`, `available_cents`, com sinal); saldo = soma, nunca editado. Um lançamento de cada tipo por item do pedido (`UQ_ledger_entries_item`): reentrega do evento não duplica.
- `pedido.faturado` → `CREDITO_PENDENTE` por item com artista: `percentOf(total líquido do item, commission_bps gravado na venda)`; produto da casa não gera. Nasce também o prazo do pedido em `commission_holds`.
- `pedido.status_alterado` para ENTREGUE marca `release_at` = entrega + 7 dias (arrependimento, CDC art. 49); o job do worker (a cada minuto, `releaseDueCommissions`, `SKIP LOCKED`) lança `DISPONIVEL` (−pendente, +disponível) dos itens não estornados. Sem a confirmação de ENTREGUE o crédito fica pendente.
- `pedido.cancelado` e `pedido.status_alterado` para REEMBOLSADO → `ESTORNO` de cada crédito, de onde ele estiver (pendente ou disponível; o disponível pode ficar negativo e o próximo repasse desconta). Créditos, liberações e estornos de um pedido são serializados por trava consultiva do pedido.
- Repasse (N3) em `/adm/artistas/[id]` (só ADMIN com 2FA): a equipe faz o Pix fora e registra valor (de R$ 50 até o disponível), data (não futura, horário de Brasília) e o identificador E2E do Pix; gera `REPASSE` (−disponível), linha em `payouts` e `audit_logs` (`payout.repasse_registrado`). Os repasses do artista são serializados (trava consultiva), então dois registros simultâneos não passam do saldo.
- `/creatorzone/vendas` (o próprio artista, pela sessão): pendente, disponível e já recebido, adesivos vendidos (unidades e comissão por produto, sem os itens estornados; o crédito guarda `product_id`, `product_name` e `quantity` da venda), extrato e repasses recebidos.
- `/adm/artistas`: lista com comissão, pendente, disponível e repassado (filtro "A repassar"); no artista, a chave Pix fica mascarada e só aparece completa pelo botão "Mostrar chave Pix" (consulta auditada, `creator.chave_pix_consultada`), e a comissão das próximas vendas é editável (`creator.comissao_alterada`; as vendas já feitas não mudam).

### Arquivos (`FileStorage`)

- Porta em `src/shared/storage` (usada por mais de um módulo). Adapter **R2** pela API S3 (path-style, região `auto`) via `fetch`, sem SDK: a assinatura SigV4 por query string está em `sigv4.ts`, conferida com o exemplo oficial da AWS. O servidor também fala com o R2 por URL assinada curta (HEAD, leitura parcial, DELETE).
- Upload **direto do navegador**: o servidor assina um `PUT` (10 min) com `content-type` e `content-length` na assinatura, então o arquivo não passa pelo nosso servidor e não pode ter outro tamanho ou tipo. O R2 não aceita upload por POST com política, por isso o tamanho vai na assinatura. Download e prévia por `GET` assinado (5 min); com nome, vira anexo.
- Depois do upload, o arquivo é conferido **pelo conteúdo** (256 KB iniciais): `detectFileKind` (PNG, PDF, SVG pelos magic bytes) e as dimensões (`pngInfo` do IHDR, `svgSize` do `viewBox`/`width`×`height`, `pdfPageSize` do primeiro `/MediaBox`). Recusado, é apagado.
- Arte (módulo `curation`, `inspectArtworkUpload(actor, key, format)`): PNG, PDF ou SVG, até 50 MB, na proporção da arte-mestre do formato com sangria (±1%: `matchesFormat`); PNG com a resolução da arte-mestre (1465 × 1465 px no quadrado, 1111 × 1465 no retrato; PDF e SVG são vetoriais, só a proporção). PDF sem `/MediaBox` legível é recusado com orientação. Chave `artes/<userId>/<uuid>.<ext>`: só o dono confirma. Só envia quem tem o cadastro de artista completo (`canSubmitArtwork`).
- Sem `R2_ACCOUNT_ID` fora de produção (ou com `FILE_STORAGE=local`, usado no E2E e recusado com `VERCEL_ENV=production`), os arquivos ficam em disco (`LOCAL_STORAGE_DIR`, padrão `.storage`) e o navegador usa `/api/storage/<chave>` com URL assinada por HMAC, no mesmo formato do R2. Em produção o R2 é obrigatório.
- R2: bucket privado; token com Object Read & Write só nele; CORS do bucket com `AllowedOrigins` = domínio do site, `AllowedMethods` = `PUT`, `GET` e `AllowedHeaders` = `content-type`. Variáveis `R2_ACCOUNT_ID`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`, `R2_BUCKET`.

### Cadastro do artista (módulo `creator`)

- O papel `ARTISTA` é concedido pela equipe (`identity:grant`); comissão, extrato e repasses ficam em `/adm/artistas`. Com ele a pessoa entra na `/creatorzone`, mas só envia artes depois do **cadastro** (`/creatorzone/cadastro`): nome artístico, CPF ou CNPJ, chave Pix (CPF, CNPJ, e-mail, celular ou aleatória, normalizada como o Banco Central registra) e aceite do termo de parceria.
- `artist_profiles` (um por conta, referência ao usuário só por id): sem linha = cadastro pendente; `status` ATIVO ou SUSPENSO. O slug nasce do nome artístico e não muda ao renomear. Comissão padrão 20% (`commission_bps`).
- CPF/CNPJ e chave Pix ficam em `document_enc` e `pix_key_enc` (`src/shared/crypto.ts`: AES-256-GCM com `DATA_ENCRYPTION_KEY`, dado associado `artist_profiles:<id>:<coluna>`, então o cifrado copiado para outra linha não abre). A tela e a auditoria só mostram o valor mascarado (`•••.•••.247-25`). Trocar os dados de repasse pede os dois de novo e o aceite do termo.
- Termo de parceria versionado em `creator/domain/terms.ts` (`PARTNERSHIP_TERMS_VERSION`): mudou o texto, nova versão, e a `/creatorzone` pede o aceite de novo. Cadastro e troca de repasse vão para `audit_logs` (`creator.cadastro_concluido`, `creator.dados_repasse_alterados`).
- Perfil público (`/creatorzone/perfil`): nome, bio (até 1000), foto (`https://` ou caminho do site até o `FileStorage`), Instagram e TikTok (só o usuário) e site (`https://`).
- **Artistas Parceiros** (`/artistas` e `/artistas/[slug]`, públicas): só artistas ATIVOS com ao menos um produto à venda, publicação mais recente primeiro (`listArtistsInStore` do catalog + `getPublicArtists` do creator, compostos em `app/_lib/partner-artists.ts`). A página do artista mostra foto (ou inicial), nome, bio, redes e os adesivos à venda; o perfil público nunca traz documento, chave Pix ou comissão. Artista SUSPENSO sai das páginas (404). O produto mostra "Arte de <artista>" com link, e a vitrine tem a seção "Artistas Parceiros".
- CNPJ alfanumérico (Receita, desde julho de 2026) aceito em `src/shared/documents.ts`, também no remetente das etiquetas.

### Conta e identidade

- Uma tabela de usuários com papéis: `CLIENTE`, `ARTISTA`, `ADMIN`, `OPERADOR_PRODUCAO`. Um artista também pode comprar.
- `/conta/*` exige sessão; `/creatorzone/*` exige `ARTISTA` aprovado; `/adm/*` exige `ADMIN` ou `OPERADOR_PRODUCAO` (permissões finas) e **2FA (TOTP)**.
- Carrinho anônimo em cookie, mesclado à conta no login (ver [Carrinho e frete](#carrinho-e-frete)).

## Identidade e acesso

- Better Auth configurado em `src/modules/identity/infra/auth.ts`, rotas em `app/api/auth/[...all]`. A instância é única (`getAuth()`), criada a partir de `DATABASE_URL`, `BETTER_AUTH_SECRET` e `BETTER_AUTH_URL`.
- Papéis em `users.roles` (`jsonb`, padrão `["CLIENTE"]`), com `input: false`: o cadastro nunca escolhe o próprio papel. Papéis mudam só por `assignRoles` (exige ADMIN com 2FA e grava `audit_logs`) ou pelo script `identity:grant`.
- `usuario.cadastrado` é publicado por **trigger** no `INSERT` em `users` (migração `CreateIdentity`), porque o Better Auth grava por conexão própria e não compartilha a transação do TypeORM.
- A equipe (`ADMIN`, `OPERADOR_PRODUCAO`) **não** recebe link mágico: o 2FA do Better Auth só vale no login por senha, e o link pularia o segundo fator.
- Regras de acesso puras em `domain/access.ts` (`decideAccess`, `authorize`); a interface usa `guardArea` (`app/_lib/guard.ts`) e redireciona pelo `deniedDestination` (`app/_lib/access.ts`).
- Server Actions usam `auth()` da API pública, que devolve `{ ok, data | error }` com mensagens em pt-BR. Não use `instanceof` com classes do Better Auth fora do módulo: proxy e páginas são bundles diferentes, com cópias diferentes da classe (`isAuthApiError` reconhece o erro pelo formato).
- Parâmetro `proximo` (para onde voltar após o login) passa sempre por `safeNext`, que só aceita caminhos internos.
- E-mails: porta `Mailer` em `src/shared/mail`. Sem `RESEND_API_KEY` saem no terminal; em produção a chave é obrigatória, salvo `MAIL_TRANSPORT=console` (usado no E2E). Rate limit do login ligado só em produção, salvo `AUTH_RATE_LIMIT`.

## Segurança e conformidade

- Dados de cartão nunca tocam o servidor (Bricks do Mercado Pago).
- Zod em toda entrada; preço sempre calculado no servidor; CSRF nativo das Server Actions.
- **Cabeçalhos** (`src/shared/http/security-headers.ts`, aplicados no `next.config.ts` a todas as respostas): CSP, HSTS (2 anos), `nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy` e `Permissions-Policy`. A CSP fecha tudo em `'self'` e libera só o Mercado Pago (Brick, `security.js`, iframes), o R2 (upload direto) e o Sentry; scripts e estilos inline ficam liberados (o Next.js injeta os dados do RSC sem nonce nas páginas estáticas). Novo serviço no navegador = nova origem na CSP, senão ele é bloqueado em silêncio.
- **Rate limit**: login e cadastro pelo Better Auth (tabela `rate_limits`); o resto por `rateLimit(nome, sujeito)` de `src/shared/rate-limit` (janela fixa em `rate_limit_counters`, upsert atômico, limpa pelo worker), por IP (`clientIp`): cupom (10 em 10 min), CEP e frete (40 em 10 min, cada consulta custa uma chamada externa), webhook de pagamento (300/min, antes da assinatura) e, por conta, exportação LGPD (5/h). Ligado só em produção; `AUTH_RATE_LIMIT=off` desliga os dois (E2E).
- **OWASP ZAP baseline** no CI, depois do E2E, contra o build de produção já com dados; os alertas aceitos (e o motivo de cada um) ficam em `.zap/rules.tsv`, e qualquer aviso novo quebra o build.
- Sessão em cookie `HttpOnly`, `Secure`, `SameSite=Lax`.
- **Sessão da equipe** (ADMIN, OPERADOR_PRODUCAO): vence `STAFF_SESSION_HOURS` (12 h) depois do login, mesmo em uso (`sessionUser` revoga e devolve null); a do cliente segue o padrão do Better Auth (7 dias, renovada com o uso). `CurrentUser.authenticatedAt` é a abertura da sessão.
- **Login recente** (`requireRecentLogin`, até `RECENT_LOGIN_MINUTES` = 15 min) nos casos de uso sensíveis: cancelamento pela equipe (reembolsa), papéis (`assignRoles` com ator), registro de repasse e chave Pix completa. Sem a data, exige também. A interface trata o `ReauthenticationRequiredError` com `redirectIfReauthRequired` (`app/_lib/reauth.ts`): manda para `/entrar?reautenticar=1&proximo=<tela>`, que pede senha (e-mail já preenchido) e o código do autenticador e volta para a tela; a pessoa repete a ação. Ação nova que mexe com dinheiro, papéis ou dado sensível entra na lista.
- **Bloqueio progressivo** do login por senha, por conta (`identity/domain/login-lockout.ts`, hooks do Better Auth em `infra/login-lockout.ts`, tabela `login_failures` por e-mail, sem EntitySchema): 5 erros seguidos bloqueiam por 1 min, e cada erro depois disso dobra o tempo (até 1 h); conta bloqueada é recusada antes de conferir a senha. Acertar zera; falhas de mais de um dia não contam. Vale para e-mail sem conta (não revela quem existe) e está sempre ligado, inclusive no E2E (use e-mails únicos). O cliente bloqueado ainda entra por link mágico; o 2FA tem o próprio bloqueio do Better Auth.
- **Teste de autorização para toda rota protegida**, incluindo IDOR (cliente não vê pedido de outro).
- Uploads em bucket privado, URL assinada de curta duração, servidos fora do domínio da aplicação (R2; no armazenamento local de dev, com `Content-Security-Policy: sandbox`).
- Dados sensíveis (CPF/CNPJ, chave Pix) cifrados em coluna (`*_enc`), com chave fora do banco (`DATA_ENCRYPTION_KEY`, ver [Cadastro do artista](#cadastro-do-artista-módulo-creator)).
- Pedidos e ledger nunca são apagados; na exclusão de conta (LGPD) o usuário é anonimizado.
- Toda ação administrativa gravada em `audit_logs` (imutável), consultada em `/adm/auditoria` (só ADMIN): mais recentes primeiro, 50 por página, filtro por área (prefixo da ação) e busca pelo id do registro ou trecho da ação; mostra autor (nome e e-mail, "Sistema" sem autor) e o antes/depois.
- LGPD (`/conta/privacidade`): **exportação** em JSON montada em `app/_lib/personal-data.ts` só com as APIs públicas e a sessão da pessoa (conta, pedidos com endereço e pagamentos; artista: perfil com documento e Pix mascarados e artes), baixada no navegador por Server Action (nada fica gravado). **Exclusão** = anonimização (`closeMyAccount` do identity): só cliente (artista e equipe saem pelo atendimento), sem pedido em andamento (`hasOpenOrders`: tudo ENTREGUE, CANCELADO, EXPIRADO ou REEMBOLSADO) e confirmando o próprio e-mail; troca nome por "Conta excluída" e e-mail por `excluida-<id>@anonimo.invalid` (nos pedidos, apaga também o CPF e o celular), apaga senha, 2FA, sessões e links mágicos, marca `users.anonymized_at`, audita sem o e-mail antigo e publica `usuario.anonimizado` (cart apaga o carrinho; ordering troca o `customer_email` dos pedidos, que ficam pela obrigação fiscal). Sem marketing no MVP, não há consentimento a pedir.
- Políticas em `/politicas/trocas|privacidade|cookies` (texto em `app/(loja)/politicas/[politica]/page.tsx`, com a data de atualização); só cookies necessários (sessão do Better Auth, `ps_cart`, `ps_cep`), sem banner de consentimento. O rodapé da loja mostra as políticas e a identificação da empresa (nome, CNPJ, endereço e e-mail) a partir do remetente do `/adm/frete`: sem ele cadastrado, o rodapé fica sem CNPJ.
- CDC e Decreto 7.962/2013: CNPJ e endereço no rodapé, resumo do pedido antes da confirmação, confirmação imediata, canal de atendimento, direito de arrependimento.
- Segredos apenas em variáveis de ambiente; `.env*` nunca commitado (manter `.env.example` atualizado); `npm audit` e Dependabot no CI.

## Observabilidade

- Logs estruturados (pino, JSON por linha) com `loggerFor("<módulo>")` de `src/shared/log.ts`, no Next.js e no worker; segredos e dados pessoais (senha, token, cookie, e-mail, documento, chave Pix) saem como `[omitido]`. Nada de `console.*` no servidor (exceção: o `Mailer` de console do desenvolvimento). `LOG_LEVEL` muda o nível; silencioso nos testes.
- Erros de requisição (render, Server Action, rota) passam por `onRequestError` em `instrumentation.ts`: log + Sentry. Sentry só com `SENTRY_DSN` (servidor e worker, `@sentry/node`) e `NEXT_PUBLIC_SENTRY_DSN` (navegador, carregado depois da página por import dinâmico para não pesar na vitrine); sem tracing e sem dados pessoais.
- Métricas da fila (`queueMetrics` de `src/shared/events`): prontos, em retry, dead letter, idade do pendente mais antigo e processados na última hora. O worker loga a cada minuto (aviso se houver dead letter) e responde `GET /metrics` em JSON na mesma porta do `/health`.

## Testes

Teste é requisito, não etapa final. Toda regra de negócio nova chega com teste (TDD recomendado no domínio).

| Camada         | Ferramenta                         | Cobre                                                                  | Meta                      |
| -------------- | ---------------------------------- | ---------------------------------------------------------------------- | ------------------------- |
| Unitário       | Vitest                             | Máquinas de estado, preço, desconto, frete grátis, comissão, validação | ≥ 95% no domínio          |
| Propriedade    | fast-check                         | Invariantes de dinheiro e transições inválidas                         | Módulos de dinheiro       |
| Integração     | Vitest + Testcontainers (Postgres) | Repositórios TypeORM, outbox + worker, idempotência, concorrência      | ≥ 85% na aplicação        |
| Contrato       | Vitest + payloads gravados         | Webhooks do Mercado Pago, contratos de eventos versionados             | Todo evento e webhook     |
| Componentes    | Vitest + Testing Library           | Carrinho, checkout, submissão de arte                                  | Fluxos críticos           |
| Ponta a ponta  | Playwright                         | Compra com Pix simulado; curadoria → publicação; ciclo no `/adm`       | Caminhos felizes + falhas |
| Acessibilidade | `@axe-core/playwright`             | WCAG 2.2 AA                                                            | Zero violações sérias     |
| Segurança      | Testes de autorização + OWASP ZAP  | IDOR, papéis, cabeçalhos                                               | Toda rota protegida       |

- Cobertura global mínima de **85%**, verificada no CI (o PR falha abaixo).
- CI (GitHub Actions): lint → typecheck → unit → integração → build → E2E.
- Testes de integração rodam as migrações reais contra o Postgres do Testcontainers.

## UX

- **Checkout curto**: conta criada dentro do checkout, mínimo de campos, endereço autopreenchido por CEP, Pix em destaque.
- **Custo total cedo**: frete estimado na página do produto e no carrinho.
- **Confiança**: pagamento seguro, CNPJ visível, política de troca clara, contador de vendidos.
- **`/adm`** segue as heurísticas de Nielsen: status visível (linha do tempo), confirmação em transições irreversíveis, filtros e ações em lote.
- **Artistas como protagonistas**: página por artista com história e rosto.
- **Navegação da loja** (`StoreHeader`): menu (gaveta à esquerda, só no celular, com categorias, materiais e páginas institucionais), logo, busca sempre visível e ícones de conta e carrinho; no desktop, barra de categorias ("Principal"). Painéis laterais pelo `<Drawer>` (`<dialog>` com `showModal()`: foco preso, Esc e clique no fundo fecham, link dentro do painel fecha ao navegar); o gatilho é um link que funciona sem JavaScript. O "Entrar" do painel volta para a página atual (`proximo`). **Mini-carrinho** (`CartDrawer`): o ícone abre o resumo num painel à direita, buscado no servidor a cada abertura (`miniCartAction`, montado por `toMiniCart`; nada de preço no navegador), com quantidade +/−, remover, quanto falta para o frete grátis e para a próxima faixa de desconto, "Finalizar compra" e "Ver carrinho"; "Adicionar ao carrinho" abre o painel (evento `carrinho:abrir`). Na listagem, os filtros ficam na lateral no desktop e num painel à esquerda no celular (sem JavaScript, o link "Filtrar e ordenar" leva ao formulário em `#filtros`); os aplicados viram chips removíveis ("Filtros aplicados") e o botão do celular mostra quantos são; na página do produto, no celular, uma barra fixa com o preço e "Adicionar" aparece quando o botão principal sai da tela (envia o mesmo formulário, `form="buy-form"`); a conta tem menu de seções (lateral no desktop). No `/adm` e na `/creatorzone`, as seções ficam numa barra lateral fixa no desktop (`AreaShell`, navegação "Seções") e numa faixa rolável no celular (um toque, sem abrir menu: a equipe troca de tela o tempo todo). O checkout fica em `app/(compra)`, com cabeçalho reduzido (logo, "Compra segura", "Voltar ao carrinho") e o rodapé legal.

## SEO

- Endereço público do site = `BETTER_AUTH_URL` (`siteUrl`/`absoluteUrl` de `src/shared/site.ts`): base do `metadataBase`, canonical, sitemap e JSON-LD.
- `app/sitemap.ts` (dinâmico, lê o banco a cada pedido): `/`, `/adesivos`, `/artistas`, `/manifesto`, categorias com produto à venda, páginas de material, produtos à venda (`listProductsForSitemap`, com `lastModified`), artistas parceiros e políticas. `app/robots.ts` fecha `/adm`, `/creatorzone`, `/conta`, `/carrinho`, `/checkout`, `/entrar`, `/cadastro`, `/acesso-negado` e `/api/`. Página nova pública entra no sitemap; página de área logada ou do funil leva `robots: { index: false }`.
- Toda página pública tem `title`, `description` e canonical. Em `/adesivos`, a listagem sem filtros (e as páginas dela) é indexada; com filtro, `noindex, follow` e canonical em `/adesivos`; a ordenação não conta como filtro.
- **Páginas de entrada indexáveis** (componente `LandingListing`): `/categorias/[slug]` (só categoria com produto à venda, senão 404) com título (H1, padrão "Adesivos de <nome>") e introdução editados em `/adm/catalogo/categorias/[id]` (só ADMIN, auditado em `catalog.categoria_alterada`; colunas `categories.heading` e `description`, até 1000 caracteres, linha em branco separa parágrafos); `/materiais/vinil-fosco|vinil-brilho|holografico` com texto fixo em `app/_lib/material-pages.ts`, linkadas no rodapé. Os atalhos de categoria da vitrine e o breadcrumb do produto levam à página da categoria; o filtro `/adesivos?categoria=` continua para refinar.
- JSON-LD montado em `app/_lib/structured-data.ts` e renderizado por `<JsonLd>`: `Organization` + `WebSite` (busca em `/adesivos?busca=`) na home; `Product` com uma `Offer` por variante (preço, `InStock` porque a produção é sob demanda, política de devolução de 7 dias) + `BreadcrumbList` no produto; `ProfilePage`/`Person` (redes em `sameAs`) + `BreadcrumbList` no artista. Mudou o bloco? Conferir no Rich Results Test.
- `/ajuda`: guia de aplicação e perguntas frequentes (`app/_lib/faq.ts`, mesmo texto na tela e no `FAQPage`; o prazo vem da configuração do catálogo, N9). Mudou uma regra citada (prazo, parcelas, arrependimento)? Atualize o texto.
- **Feed do Google Merchant** (`/feed/google.xml`, rota de integração fora de `app/api` para não cair no `Disallow: /api/`): um item por variante (`g:id` = SKU, `g:item_group_id` = slug), preço em BRL, `in_stock` (produção sob demanda); produto sem imagem de vitrine fica de fora. Montado por `merchantFeed` em `app/_lib/merchant-feed.ts`.
- Compartilhamento: `app/opengraph-image.tsx` (imagem padrão da marca, `next/og`); produto e artista usam a própria imagem. Lighthouse mede também a categoria SEO (meta 100).

---

## Estado do sistema

O MVP foi construído em etapas, cada uma fechada com testes, CI verde e medição das telas:

1. **Fundação técnica**: TypeScript estrito, Vitest + Playwright + axe com cobertura mínima de 85%, CI, PostgreSQL em Docker, TypeORM com migrações, fronteiras de módulo no ESLint, `money.ts` e o kit de componentes CSS.
2. **Base transversal**: fila de eventos (outbox, `SKIP LOCKED`, retry, dead letter), Better Auth com senha, link mágico, papéis e 2FA obrigatório no `/adm`, `proxy.ts`, notificações e auditoria.
3. **Catálogo e vitrine**: produtos, variantes, categorias, `/adm/catalogo`, vitrine com selos calculados, busca com filtros e SEO.
4. **Carrinho, preço e frete**: carrinho anônimo com mescla no login, desconto progressivo, cupons, frete por CEP (Melhor Envio) e frete grátis.
5. **Checkout e pagamento**: pedido com máquina de estados, checkout em uma página com conta embutida, Mercado Pago (Pix e cartão), webhook assinado, expiração e e-mail a cada status.
6. **Operação**: `/adm/pedidos`, NF-e manual, quadro de produção, expedição com etiqueta, cancelamento com reembolso (saga), auditoria e dead letter no `/adm`.
7. **Artistas**: cadastro com dados cifrados, upload direto ao R2 com validação de formato e resolução, curadoria, produto nascido da arte aprovada e páginas de Artistas Parceiros.
8. **Comissões e go-live**: extrato e repasse do artista, painel do `/adm`, LGPD (exportação, exclusão e políticas), endurecimento (cabeçalhos, rate limit, ZAP, logs, Sentry, métricas da fila), bloqueio progressivo do login, sessão curta e login recente para a equipe, Lighthouse ≥ 90 na vitrine.

### Falta para o go-live

- Deploy com worker persistente, credenciais de produção do Mercado Pago e webhook configurado: passo a passo em [`docs/go-live.md`](docs/go-live.md), com `npm run env:check -- web|worker` para conferir as variáveis (`src/shared/env-check.ts`: obrigatórias por serviço, formato e atalhos de teste proibidos).
- Conferir os critérios abaixo em produção.

### Critérios de pronto do MVP

- Compra real em produção com Pix.
- Pedido percorre todo o ciclo até ENVIADO, com notificação a cada etapa.
- Artista envia arte e a vê publicada.
- Cobertura ≥ 85% e E2E dos três fluxos verdes no CI.
- Lighthouse ≥ 90 em performance e acessibilidade na vitrine.

### Próximas tarefas

Etapas depois do MVP, na ordem sugerida. Cada uma segue a [Definição de Pronto](#definição-de-pronto) e se apoia nas decisões D1 a D6 de [Decisões tomadas](#decisões-tomadas).

| #   | Etapa                                                       | Depende de                                         |
| --- | ----------------------------------------------------------- | -------------------------------------------------- |
| 9   | Go-live (ver [Falta para o go-live](#falta-para-o-go-live)) | —                                                  |
| 10  | SEO e rotas da loja (concluída)                             | D3 e D4                                            |
| 11  | Navegação da loja em painéis laterais (concluída)           | 10 (mexe nos mesmos layouts e links)               |
| 12  | Teste do equipamento (spike)                                | —                                                  |
| 13  | Editor de enquadramento e arquivos da arte                  | 12 (sangria e margem de segurança medidas), D1, D5 |
| 14  | Lotes de impressão (folha montada, imprimir e cortar)       | 12 e 13, D2, D6                                    |
| 15  | Observabilidade em produção (planejada, ver `plano.md`)     | 9 (no ar); decisões O1 a O6 do `plano.md`          |

#### 10. SEO e rotas da loja (concluída em 09/12/2026)

Feito: rotas curtas na raiz com 301 das antigas (D3), home como vitrine e `/manifesto` (D4), sitemap, robots, canonical, Open Graph, JSON-LD, páginas de categoria e de material, `/ajuda` (guia de aplicação e perguntas frequentes com `FAQPage`), `alt` com o artista na página do produto e feed do Google Merchant em `/feed/google.xml`; regras em [SEO](#seo). Falta só configuração, no go-live: verificar o domínio no Google Search Console e enviar o `sitemap.xml`; criar a conta no Merchant Center com o feed, o frete (PAC/SEDEX) e a política de devolução de 7 dias.

#### 11. Navegação da loja em painéis laterais (concluída em 09/12/2026)

Feito: cabeçalho com busca e ícones, menu e conta em painéis laterais, mini-carrinho, barra de categorias, checkout com cabeçalho reduzido, chips de filtros, barra fixa de compra no celular, menu da conta e barra lateral no `/adm` e na `/creatorzone`; regras em [UX](#ux). Depois (15/12/2026): na página do produto, a imagem amplia num `<dialog>` (`ProductZoom`: clique aproxima 2,5× no ponto, o ponteiro move; sem JavaScript, o link abre a imagem) e "Compare o tamanho" desenha os tamanhos à venda, no formato e com a arte, ao lado de um cartão de crédito na mesma escala (`SizeCompare`). No celular, os filtros da listagem abrem num painel à esquerda (`<Drawer>`); sem JavaScript, o link leva ao formulário da página (`#filtros`, mostrado por `:target`).

#### 12. Teste do equipamento (spike, antes de codar 13 e 14)

Equipamento: **Epson EcoTank L3250** (jato de tinta, **só até A4**, sem impressão sem margem em A4), **laminadora BOPP Importway IW003/IW004** (boca de 350 mm, A3 a A6) e **Brother ScanNCut SDX125** (base de 12 × 12″, 305 × 305 mm, que comporta a A4; lê marcas de registro com o scanner próprio no "Imprimir e cortar" do CanvasWorkspace; arquivo nativo `.fcm`, importa SVG pelo CanvasWorkspace).

Medir e registrar: margem real de impressão da L3250 em cada mídia (vinil fosco, brilho, holográfico); se a ScanNCut lê as marcas **depois** da laminação BOPP (o brilho pode refletir no scanner; senão, laminar só a área das peças ou deixar as marcas fora da película); desvio do corte (define a sangria, hoje 2 mm, e a margem de segurança interna); configuração da impressora por mídia (tipo de papel e qualidade) e da ScanNCut (lâmina, pressão, velocidade); se a escala sai exata imprimindo PDF pelo navegador em "Tamanho real". **Kit pronto** em `/adm/producao/calibracao` (equipe de produção): folha A4 em tamanho real (molduras a 3, 5 e 8 mm da borda para a margem real, réguas de 100 mm para a escala, marcas de registro nos cantos, amostras quadrada, retrato e redonda de 5 e 8 cm com sangria de 2 mm) e o arquivo de corte em SVG com a mesma origem (`production/domain/calibration.ts`), mais o roteiro do teste. Falta só a execução física e o registro dos números aqui (as margens medidas vão direto para `/adm/producao/folha`, sem código); até lá vale a folha atual (D7), e nenhuma etapa espera por isso. **Corrige a regra de folhas** em [Curadoria](#curadoria-de-artes): a A3 sai (a impressora não imprime A3) e o aproveitamento passa a ser calculado pelo montador do lote.

#### 13. Editor de enquadramento e arquivos da arte (concluída em 09/12/2026)

Feito: enquadramento guardado no envio e conferido por `framingProblem`; editor em canvas na `/creatorzone` e no produto da casa no `/adm/catalogo` (arrastar, zoom, pinça, girar, guias, dpi, prévia por material e, no contorno, a linha de corte com a borda branca); derivados no worker com `sharp` (arquivo de impressão em 300 dpi e vitrine com a marca d'água D5, imagem padrão do produto, script `curation:derivados` para as artes antigas); corte em contorno (D1) com o arquivo de corte em SVG. Regras em [Curadoria](#curadoria-de-artes).

A margem de segurança (`SAFETY_MM`, 3 mm) e a sangria (2 mm) ficam como estão (D7) até a medição da etapa 12.

#### 14. Lotes de impressão (concluída em 09/12/2026)

Feito: checklist das impressões pendentes, prévia das folhas A4 com o aproveitamento e as sugestões para a última folha, montagem com o menor desperdício (MaxRects com rotação, testes de propriedade), PDF de impressão em tamanho real com marcas de registro, cabeçalho e régua, arquivo de corte SVG por folha, impressão num clique pelo iframe, ficha e mapa do lote, estados do lote movendo os itens e os eventos do pedido; regras em [Produção](#produção). Sem diálogo de impressão, só configurando o Chrome do computador da produção com `--kiosk-printing` (configuração, não código).

Depois (15/12/2026): encaixe do contorno pela forma do corte (regras em [Produção](#produção)).

Ficou para depois: confirmar na impressora as marcas de registro no padrão da ScanNCut e a configuração por mídia (`MEDIA_SETTINGS`, "a confirmar"), etapa 12; arte em PDF no lote (hoje imprime à parte: o `sharp` do worker não lê PDF, e rasterizar pediria uma dependência nova, como o pdfium).

### Pós-MVP (não implementar sem decisão)

Split automático de repasse, NF-e automática, brindes por faixa, combos, avaliações, WhatsApp/push, rastreio por webhook da transportadora, personalizados com arte do cliente, extração do primeiro módulo como serviço com troca do outbox por broker.

## Definição de Pronto

Toda tarefa:

- Código respeita as fronteiras de módulo e as regras deste arquivo.
- Testes da camada correspondente escritos e passando; cobertura não cai abaixo de 85%.
- Lint, typecheck, testes e build verdes no CI.
- Migrações geradas e revisadas quando o schema muda.
- Texto da interface em pt-BR, responsivo, usando a paleta e as fontes do projeto.
- Rotas protegidas com teste de autorização.
- `AGENTS.md` (regras, comandos, decisões e [Estado do sistema](#estado-do-sistema)) e `.env.example` atualizados quando aplicável.
- Telas novas ou alteradas verificadas no Chrome DevTools (MCP) conforme a [rotina de desempenho](#rotina-de-desempenho), com os resultados na descrição do PR.

## Rotina de desempenho

A cada implementação que crie ou altere telas, meça as Web Vitals com o Chrome DevTools MCP antes de abrir o PR.

1. Meça o build de produção, nunca o `npm run dev` (a compilação sob demanda distorce LCP e TTFB): `npm run build` e `BETTER_AUTH_URL=http://localhost:3001 MAIL_TRANSPORT=console SHIPPING_QUOTER=tabela PAYMENT_GATEWAY=simulado FILE_STORAGE=local npx next start -p 3001` (com `npm run worker` ao lado para telas que dependem da fila, como o pedido pago).
2. Abra a tela em contexto isolado e emule celular: viewport `412x915x2.625,mobile,touch`, rede **Slow 4G** e CPU **4x**.
3. Rode `performance_start_trace` com cache limpo para ver LCP, CLS e os insights (causas de deslocamento, fases do LCP).
4. Para cada tela, recarregue com `ignoreCache` e rode `evaluate_script` com `sourcePath: scripts/web-vitals.js` (TTFB, FCP, LCP, CLS e o elemento do LCP).
5. Telas logadas: crie uma conta de teste pela interface (nunca a de uma pessoa real); para o `/adm`, ative o 2FA pela tela.
6. Confira o console (`list_console_messages`) sem erros nem avisos novos.

Metas (limiar "bom" do Google, medido na emulação acima):

| Métrica | Meta    | Observação                                                                               |
| ------- | ------- | ---------------------------------------------------------------------------------------- |
| LCP     | ≤ 2,5 s |                                                                                          |
| FCP     | ≤ 1,8 s |                                                                                          |
| CLS     | ≤ 0,1   |                                                                                          |
| TTFB    | ≤ 0,8 s | No Slow 4G ~560 ms são latência emulada; o tempo do servidor deve ficar abaixo de 100 ms |

CLS por troca de fonte: a fonte de reserva do `next/font` usa `local(Arial)`, que não existe no Linux nem na maioria dos Android; até a fonte chegar, o texto sai na `sans-serif` do sistema. Meça o CLS com cache frio (contexto isolado novo) e prefira textos curtos ou linhas fixas onde a quebra empurra o resto da tela (ex.: nome do item do carrinho em uma linha com reticências).

Tela fora da meta não entra no PR sem correção ou justificativa registrada.

**Lighthouse** (meta ≥ 90 em performance e acessibilidade na vitrine `/` e em `/adesivos`), contra o mesmo build de produção, sem dependência no projeto:

```
CHROME_PATH=$(ls -d ~/.cache/ms-playwright/chromium-*/chrome-linux*/chrome | tail -1) \
  npx -y lighthouse@13 http://localhost:3001/ --form-factor=mobile \
  --only-categories=performance,accessibility --throttling.cpuSlowdownMultiplier=<m> \
  --chrome-flags="--headless=new --no-sandbox" --output=json --output-path=lh.json
```

O 4x padrão do Lighthouse supõe uma máquina com `benchmarkIndex` ~1500 (está em `environment.benchmarkIndex` do relatório); o Codespaces fica em ~450–700 e o 4x vira um celular muito mais lento que o de referência (TBT de 3 s). Calibre `m ≈ 4 × benchmarkIndex / 1500` (1,2 no Codespaces). Medição de 09/12/2026 (m = 1,2): vitrine 96–97 e produtos 98 em performance, 100 em acessibilidade, boas práticas e SEO. Em produção, confira com o PageSpeed Insights no domínio real.

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->
