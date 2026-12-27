# Paster Stick

A Paster Stick produz adesivos com impressão de alta qualidade. O site começou como uma landing page para artistas; o MVP (etapas 1 a 14, ver [`docs/historico-mvp.md`](docs/historico-mvp.md)) o transformou em uma plataforma de dois lados (artistas ↔ fãs) com e-commerce, área administrativa e área de criadores. Está no ar em **https://pasterstick.com.br** (ver [Estado do sistema](#estado-do-sistema)).

O posicionamento da marca vale para todas as telas: **"Na era da IA, o que é humano vale ainda mais"**. Arte humana, autenticidade e independência do artista.

## Mapa dos documentos

Este arquivo é carregado em toda sessão: traz só o que vale para qualquer tarefa (arquitetura, convenções, regras transversais, comandos e decisões). O detalhe fica em `docs/`, lido quando a tarefa toca a área.

| Documento                                                                | Conteúdo                                                                                                 |
| ------------------------------------------------------------------------ | -------------------------------------------------------------------------------------------------------- |
| `AGENTS.md`                                                              | Regras transversais, arquitetura, convenções, comandos e decisões                                        |
| [`docs/regras/`](docs/regras/)                                           | Regras de negócio por área ([Regras de negócio](#regras-de-negócio)): leia a da área antes de mexer nela |
| [`plano.md`](plano.md)                                                   | Plano de evolução pós-MVP: diagnóstico, sprints 1 a 10 (segurança primeiro) e trilhas                    |
| [`docs/plano-observabilidade.md`](docs/plano-observabilidade.md)         | Detalhe da trilha de observabilidade (OB1 a OB7)                                                         |
| [`docs/plano-mvp.md`](docs/plano-mvp.md)                                 | Plano do MVP: justificativas, diagramas, modelo relacional (seção 6.2) e referências                     |
| [`docs/historico-mvp.md`](docs/historico-mvp.md)                         | Como cada etapa do MVP foi feita e o que ficou para depois                                               |
| [`docs/deploy.md`](docs/deploy.md), [`docs/go-live.md`](docs/go-live.md) | Produção (Vercel, Supabase, Render) e passo a passo do go-live                                           |
| [`docs/desempenho.md`](docs/desempenho.md)                               | Rotina de medição das telas (Web Vitals e Lighthouse)                                                    |
| [`docs/seguranca/`](docs/seguranca/)                                     | Modelo de ameaças, revisão ASVS e decisão da CSP                                                         |
| [`docs/operacao.md`](docs/operacao.md)                                   | Segredos (onde ficam e como trocar), troca de chaves, recuperação de acesso e retenção de dados          |

Em caso de conflito, **este arquivo prevalece** e o outro documento deve ser corrigido. Os documentos de `docs/regras/` têm a mesma força das regras daqui: mudou uma regra, atualize o documento da área no mesmo PR. Funcionalidade da lista pós-MVP só entra com decisão registrada em [Decisões tomadas](#decisões-tomadas).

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

### Stack

| Área            | Escolha                                                                                                                                                                                 |
| --------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Banco           | PostgreSQL (Docker Compose em desenvolvimento)                                                                                                                                          |
| ORM/migrações   | **TypeORM** (`typeorm` + `pg`), detalhes em [Persistência](#persistência-com-typeorm)                                                                                                   |
| Autenticação    | **Better Auth** com sessão em banco, e-mail/senha (Argon2id), link mágico e 2FA TOTP; RBAC próprio, detalhes em [Identidade](docs/regras/identidade-e-seguranca.md#identidade-e-acesso) |
| Pagamento       | **Mercado Pago**, detalhes em [Pagamentos](docs/regras/pagamentos.md#pagamentos-com-mercado-pago)                                                                                       |
| Frete           | Melhor Envio (Correios PAC/SEDEX)                                                                                                                                                       |
| Arquivos        | Object storage compatível com S3 (Cloudflare R2), URLs assinadas                                                                                                                        |
| E-mail          | Resend via API HTTP (porta `Mailer` em `src/shared/mail`); templates em funções TypeScript no módulo `notification`                                                                     |
| Validação       | Zod em toda Server Action e rota                                                                                                                                                        |
| Senhas          | Argon2id                                                                                                                                                                                |
| Observabilidade | Logs estruturados (pino), Sentry, métricas da fila                                                                                                                                      |
| Testes          | Vitest, Testing Library, fast-check, Testcontainers, Playwright, `@axe-core/playwright`                                                                                                 |
| Hospedagem      | Site na **Vercel** (Hobby); **worker persistente** da fila no **Render** (Free, Web Service), ver [`docs/deploy.md`](docs/deploy.md)                                                    |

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

No Windows, o `.gitattributes` força LF nos arquivos de texto (o Prettier exige); o npm 12 pode bloquear scripts de instalação (`npm install-scripts ls`), sem efeito nos testes até aqui.

Produção (Vercel + Supabase, worker no Render) e Codespaces: [`docs/deploy.md`](docs/deploy.md).

Aplicação:

- `npm run worker`: processo consumidor da fila de eventos e do job de expiração de pedidos (rode junto com o `npm run dev` para os e-mails saírem e os pedidos pagos serem confirmados). `WORKER_HEALTH_PORT` (ou `PORT`, no Render) liga um `GET /health` (o Playwright sobe o worker na porta 3099)
- `npm run identity:grant -- <email> ADMIN`: concede papéis a um usuário já cadastrado (ex.: o primeiro admin), com auditoria
- `npm run identity:reset-2fa -- <email> --por <email-do-admin> --motivo "..." [--senha]`: tira o 2FA de quem perdeu autenticador e códigos, autorizado por outro ADMIN com 2FA, auditado; `--senha` manda junto o link de senha nova (perdeu tudo); roteiro em [`docs/operacao.md`](docs/operacao.md#recuperação-de-acesso-da-equipe)
- `npm run auth:schema`: mostra o SQL que falta no banco para a configuração atual do Better Auth (copie para uma migração)
- `npm run env:check -- web|worker`: confere as variáveis de produção do site ou do worker (obrigatórias, formato, credenciais de teste e atalhos de E2E proibidos), sem rede; com o arquivo da Vercel: `node --env-file=.env.production --import tsx scripts/env-check.ts web`
- `npm run storage:check`: envia, lê e apaga um arquivo pequeno no R2 configurado no `.env` (confere credenciais e assinatura)
- `npm run crypto:reencrypt [-- --aplicar]`: na troca da `DATA_ENCRYPTION_KEY`, recifra os dados sensíveis com a chave atual (sem `--aplicar` só simula); roteiro em [`docs/operacao.md`](docs/operacao.md#data_encryption_key)
- `npm run curation:derivados`: gera o arquivo de impressão e a imagem de vitrine das artes enviadas antes do editor de enquadramento (último envio de cada arte sem derivados; rode uma vez depois do deploy da migração `AddArtworkDerivatives`)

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

**Loja** (rotas na raiz, em `app/(loja)/`; as antigas `/clientzone/*` redirecionam em 301 pelo `next.config.ts`, D3): vitrine em `/` (destaques, novidades, mais vendidos, artistas, selos de confiança e chamada para artistas), `/manifesto`, `/adesivos` com filtros (categoria, material, artista, preço) e ordenação, `/adesivos/[slug]` com variantes, tabela de desconto, prazo e frete por CEP, `/artistas` e `/artistas/[slug]` ("Artistas Parceiros"), `/carrinho`. Autenticado: `/checkout` (endereço → frete → pagamento → confirmação em uma página), `/conta/pedidos[/id]` (linha do tempo e rastreio), `/conta/seguranca` (2FA, troca de senha e aparelhos conectados), `/conta/dados` (nome e troca de e-mail com confirmação no endereço novo), `/conta/enderecos` (até 5 endereços guardados, um padrão, que preenchem o checkout), `/conta/privacidade` (LGPD), `/conta/atendimento[/A1001]` (chamados e a conversa). Atendimento: `/ajuda/contato` (com ou sem conta, protocolo `#A1001`). Acesso, fora da loja: `/entrar` (e `/entrar/verificar`, código do 2FA), `/cadastro`, `/esqueci-a-senha` e `/redefinir-senha`.

**`/adm`**: painel (`/adm`: o ADMIN vê vendas, pedidos pagos, ticket médio e adesivos vendidos em 7, 30 ou 90 dias, sem cancelados nem reembolsados, curadoria pendente e artistas a repassar; toda a equipe vê pedidos por status e a fila de impressão por etapa; cada módulo expõe só a contagem: `getSalesSummary`, `countOrdersByStatus`, `countPrintQueue`, `countReviewQueues`, `countSupportQueue`; o ADMIN vê também o funil de compra do período, `getFunnelSummary`), pedidos, produção (kanban), expedição, pagamentos (parcelamento), catálogo (produtos, variantes, preços, categorias, cupons, descontos), curadoria, artistas (comissão, extrato, repasses), clientes (somente leitura), auditoria, fila de eventos (dead letter), atendimento (ADMIN e OPERADOR_PRODUCAO: fila com prazo de 5 dias, resposta por e-mail, notas internas).

**`/creatorzone`**: onboarding (CPF/CNPJ, chave Pix, termo de parceria), perfil público, submissão de artes, "Minhas artes" (status e comentários da curadoria), vendas e repasses.

## Decisões tomadas

As recomendações da seção 2 do [`docs/plano-mvp.md`](docs/plano-mvp.md) foram aceitas, com dois ajustes: ORM = TypeORM e gateway = Mercado Pago.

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

Módulos: `identity`, `catalog`, `pricing`, `cart`, `ordering`, `payment`, `production`, `shipping`, `creator`, `curation`, `payout`, `notification`, `audit`, `support`, `funnel`.

Comunicação entre módulos:

1. **Eventos** (assíncrono, preferencial) pela fila transacional;
2. **API pública do módulo** (`src/modules/<nome>/index.ts`), síncrona, só para leitura ou quando a consistência imediata é obrigatória.

Regras invioláveis:

- Nenhum módulo acessa tabelas, entidades ou repositórios de outro.
- `app/` e `worker/` importam apenas `src/modules/*/index.ts` e `src/shared/*`; um módulo não importa o interior de outro (use o alias `@/modules/<nome>`). Dentro do módulo, `application/` não importa `infra/` (depende de portas). Tudo isso é verificado pelo `eslint-plugin-boundaries` em `eslint.config.mjs`.
- `domain/` é TypeScript puro: sem I/O, sem TypeORM, sem Next.js, sem SDK de terceiros.
- Notificações são disparadas **apenas** por handlers de eventos, nunca chamadas diretamente por outro módulo. Única exceção: e-mails de autenticação (link mágico, confirmação do e-mail, senha nova) saem na hora pela porta `Mailer`, porque levam um token secreto que não deve passar pela fila.
- O acesso por papel é checado no `proxy.ts` do Next.js (antigo middleware) **e repetido** nos layouts (`guardArea`) e em cada caso de uso (`authorize`). Toda Server Action valida a sessão por conta própria: o proxy pode não cobrir a rota em que ela roda. O teste `app/_lib/server-actions.test.ts` lista toda action exportada e reprova a que não lê a sessão (`getCurrentUser`) e não está na lista de públicas, com motivo.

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

## Fila de eventos (Transactional Outbox)

1. O caso de uso altera o agregado **e** insere o evento em `outbox_events` na **mesma transação**.
2. O worker lê eventos pendentes com `SKIP LOCKED` (vários workers sem duplicar), entrega aos handlers e marca `processed_at`.
3. Falha → retry com backoff exponencial; após N tentativas (10) vai para **dead letter**, em `/adm/fila` (só ADMIN): **reprocessar** (volta à fila com as tentativas zeradas; handlers já concluídos não repetem, por `processed_events`) ou **encerrar sem reprocessar** com o que foi feito (ganha `processed_at`; ex.: reembolso feito no painel). As duas ações são auditadas (`fila.evento_reprocessado`, `fila.evento_descartado`).
4. Entrega é _at-least-once_: todo handler é **idempotente** (`processed_events` com chave `event_id + handler`).
5. Interface `EventBus` em `src/shared/events`, para trocar por RabbitMQ/SQS/Kafka sem mexer no domínio.

Contrato: `{ id (UUID), type, version, occurredAt, aggregateId, payload }`. Eventos são **versionados**: mudar payload exige nova versão, sem quebrar a anterior.

| Evento                            | Publicado por | Consumidores                                                                                                                    |
| --------------------------------- | ------------- | ------------------------------------------------------------------------------------------------------------------------------- |
| `usuario.cadastrado`              | identity      | notification                                                                                                                    |
| `usuario.anonimizado`             | identity      | cart (apaga o carrinho), ordering (tira o e-mail, o CPF e o celular dos pedidos), support (tira o nome e o e-mail dos chamados) |
| `usuario.senha_alterada`          | identity      | notification (aviso ao dono, AS3; por trigger, como os dois abaixo)                                                             |
| `usuario.email_alterado`          | identity      | notification (aviso no e-mail antigo)                                                                                           |
| `usuario.2fa_desligado`           | identity      | notification (aviso ao dono)                                                                                                    |
| `artista.dados_repasse_alterados` | creator       | notification (aviso ao artista, chave mascarada)                                                                                |
| `pedido.criado`                   | ordering      | funnel (etapa "pedido criado"; a cobrança é gerada na hora, ver abaixo)                                                         |
| `pagamento.criado`                | payment       | ordering (→ AGUARDANDO_PAGAMENTO)                                                                                               |
| `pagamento.aprovado`              | payment       | ordering (→ PAGO), payment (cancela cobranças pendentes)                                                                        |
| `pagamento.recusado`              | payment       | ordering, notification (cartão recusado)                                                                                        |
| `pagamento.reembolsado`           | payment       | ordering (PAGO/FATURADO → REEMBOLSADO se o reembolso veio de fora)                                                              |
| `pedido.pago`                     | ordering      | pricing (grava o uso do cupom)                                                                                                  |
| `pedido.faturado`                 | ordering      | **production** (cria print_jobs), payout (crédito pendente). v2 traz o `format` do item; v1 = QUADRADO                          |
| `pedido.status_alterado`          | ordering      | notification (toda mudança), payout (ENTREGUE inicia o prazo; REEMBOLSADO estorna), funnel (AGUARDANDO_PAGAMENTO e PAGO)        |
| `impressao.iniciada`              | production    | ordering (FATURADO → EM_PRODUCAO)                                                                                               |
| `impressao.concluida`             | production    | ordering (→ PRONTO_PARA_ENVIO quando todos concluírem)                                                                          |
| `lote.montado`                    | production    | production (gera o PDF de impressão e os arquivos de corte do lote)                                                             |
| `pedido.enviado`                  | shipping      | ordering (→ ENVIADO), notification (e-mail com rastreio)                                                                        |
| `pedido.cancelado`                | ordering      | payment (reembolso), production (tira da fila), pricing (libera o cupom), payout (estorno)                                      |
| `arte.enviada`                    | curation      | notification (equipe: contas ADMIN; ações da curadoria vão direto para `audit_logs`)                                            |
| `arte.status_alterado`            | curation      | notification (artista)                                                                                                          |
| `arte.aprovada`                   | curation      | catalog (cria produto em rascunho ligado ao artista)                                                                            |
| `arte.da_casa_enviada`            | curation      | curation (gera os derivados da arte do produto da casa)                                                                         |
| `produto.publicado`               | catalog       | curation (arte → PUBLICADA)                                                                                                     |
| `produto.despublicado`            | catalog       | curation (arte → DESPUBLICADA)                                                                                                  |
| `atendimento.aberto`              | support       | notification (protocolo por e-mail, sem o texto digitado)                                                                       |
| `atendimento.respondido`          | support       | notification (resposta da equipe por e-mail)                                                                                    |

O fluxo de compra é uma **saga coreografada**: cada passo reage ao evento anterior e tem compensação (cancelamento → reembolso → estorno de comissão). A cobrança é criada **na hora**, pela Server Action (`placeOrder` e depois `payWithPix`/`payWithCard`, APIs públicas): o QR Code e a resposta do cartão não podem esperar o worker. O pagamento publica `pagamento.criado`, e o pedido vira AGUARDANDO_PAGAMENTO pelo evento. O e-mail de "pagamento confirmado" sai do `pedido.status_alterado` (não do `pedido.pago`), para não duplicar.

## Regras de negócio

As regras de cada área estão em `docs/regras/`. **Antes de alterar um módulo, leia o documento da área.**

| Área                              | Documento                                                            | Onde no código                                                          |
| --------------------------------- | -------------------------------------------------------------------- | ----------------------------------------------------------------------- |
| Catálogo, preço, carrinho e frete | [`catalogo-e-carrinho.md`](docs/regras/catalogo-e-carrinho.md)       | `catalog`, `pricing`, `cart`, cotação do `shipping`                     |
| Pedidos, cancelamento e reembolso | [`pedidos.md`](docs/regras/pedidos.md)                               | `ordering` (máquina de estados, checkout, NF-e, saga)                   |
| Pagamentos (Mercado Pago)         | [`pagamentos.md`](docs/regras/pagamentos.md)                         | `payment`, webhook, Brick e Pix                                         |
| Produção e expedição              | [`producao-e-expedicao.md`](docs/regras/producao-e-expedicao.md)     | `production` (quadro, lotes, folhas, encaixe), etiqueta do `shipping`   |
| Artistas                          | [`artistas.md`](docs/regras/artistas.md)                             | `curation`, `creator`, `payout`, `FileStorage`, editor de enquadramento |
| Identidade, segurança e LGPD      | [`identidade-e-seguranca.md`](docs/regras/identidade-e-seguranca.md) | `identity`, `audit`, `proxy.ts`, `app/_lib`                             |
| Central de atendimento            | [`atendimento.md`](docs/regras/atendimento.md)                       | `support`, `/ajuda/contato`, `/conta/atendimento`, `/adm/atendimento`   |
| Loja: navegação e SEO             | [`loja-ux-e-seo.md`](docs/regras/loja-ux-e-seo.md)                   | `app/(loja)`, `app/(compra)`, sitemap, JSON-LD, feed                    |

Invariantes que valem em qualquer área (o detalhe está nos documentos):

- **Preço só no servidor**: o cliente envia apenas SKU/`variantId` e quantidade (no checkout, também o total que viu, para conferir); o carrinho guarda só SKU e quantidade.
- **Snapshot no pedido**: o item grava nome, variante, formato, preço unitário, desconto rateado e comissão do artista no momento da venda; o endereço de entrega também.
- **Total** = itens − descontos + frete, nunca negativo; desconto nunca maior que o subtotal; rateio com `allocate` (testes de propriedade em `pricing/domain/price.test.ts`).
- **Pedido** só muda pela máquina de estados do domínio (diagrama em [`pedidos.md`](docs/regras/pedidos.md)): toda transição é validada, vai para `order_status_history`, publica evento e notifica o cliente. Transição feita pela equipe leva a `version` vista na tela e vai para `audit_logs`.
- **Produção sob demanda**: disponível = produto publicado + variante ativa; `print_job` só nasce de `pedido.faturado`.
- **Cancelamento** livre até a impressão começar (N10); as compensações (reembolso, fila, cupom, comissão) saem pela saga.
- **Imutáveis**: `ledger_entries`, `payouts` e `audit_logs` só recebem INSERT (trigger); pedidos nunca são apagados (LGPD anonimiza).
- **Calculado, nunca à mão**: selos "Novo" e "Mais Vendido", saldo do artista, prazo de produção (uma fonte só, N9).
- **Estável**: slug e SKU não mudam ao renomear; variantes nunca são apagadas (ficam inativas).
- Toda regra nova chega com teste (ver [Testes](#testes)).

## Segurança e conformidade

Essencial (detalhes, LGPD e políticas em [`identidade-e-seguranca.md`](docs/regras/identidade-e-seguranca.md)):

- Dados de cartão nunca tocam o servidor (Bricks do Mercado Pago, escopo PCI SAQ A).
- Zod em toda entrada; preço sempre calculado no servidor; CSRF nativo das Server Actions; parâmetro `proximo` sempre por `safeNext`.
- Cabeçalhos em `src/shared/http/security-headers.ts` (CSP, HSTS, `X-Frame-Options`): **novo serviço no navegador = nova origem na CSP**, senão é bloqueado em silêncio. `/checkout`, `/conta`, `/creatorzone` e `/adm` têm CSP com nonce gerado no proxy ([`docs/seguranca/csp.md`](docs/seguranca/csp.md)); todo E2E reprova violação de CSP (specs importam `test` de `tests/e2e/support/test.ts`).
- Modelo de ameaças ([`docs/seguranca/ameacas.md`](docs/seguranca/ameacas.md)) e revisão ASVS ([`docs/seguranca/asvs.md`](docs/seguranca/asvs.md)): fluxo novo de dinheiro ou dado pessoal atualiza os dois. ZAP **ativo** mensal no workflow `zap-ativo.yml`, só contra o build efêmero (nunca a produção).
- **Teste de autorização para toda rota protegida**, incluindo IDOR (recurso de outra pessoa é tratado como inexistente, 404).
- **Login recente** (`requireRecentLogin`, 15 min) em ação que mexe com dinheiro, papéis ou dado sensível (inclusive dados de repasse do artista, comissão e exclusão da conta); ação nova desse tipo entra na lista.
- Dados sensíveis (CPF/CNPJ, chave Pix) cifrados em coluna (`*_enc`, AES-256-GCM com `DATA_ENCRYPTION_KEY` e dado associado à linha); tela, auditoria e exportação só com o valor mascarado. Coluna cifrada nova entra na recifragem (`reencrypt*` do módulo e `scripts/reencrypt.ts`). Troca de segredo e retenção: [`docs/operacao.md`](docs/operacao.md).
- Dado pessoal novo tem prazo de retenção na tabela do `docs/operacao.md` e na política de privacidade; o apagamento roda no job de retenção do worker (de hora em hora). Registros de acesso (sessão com IP) ficam 6 meses (Marco Civil, art. 15).
- Toda ação administrativa em `audit_logs` (imutável, `/adm/auditoria`).
- Rate limit por `rateLimit(nome, sujeito)` (`src/shared/rate-limit`) em toda rota que custa chamada externa ou pode ser abusada; ligado só em produção. O do Better Auth não cobre as Server Actions (só `/api/auth/*`): action de autenticação nova leva `tooManyAttempts` própria. Upload e criação de pedido têm limite por conta (AS5); a lista `RATE_LIMITED` de `app/_lib/server-actions.test.ts` reprova a action que perder o limite (action nova desse tipo entra na lista).
- OWASP ZAP baseline no CI; alerta novo quebra o build (aceitos em `.zap/rules.tsv`, com motivo).
- Segredos só em variáveis de ambiente; `.env*` nunca commitado; variável nova vai para o `.env.example` e, se for de produção, para `src/shared/env-check.ts`.
- Cadeia de suprimentos: `npm audit` no CI (alta ou crítica em produção reprova), Dependabot, CodeQL `security-extended` e _push protection_. Alerta do Dependabot ou do CodeQL é tratado antes de feature; relato de vulnerabilidade pelo [`SECURITY.md`](SECURITY.md).

## Observabilidade

- Logs estruturados (pino, JSON por linha) com `loggerFor("<módulo>")` de `src/shared/log.ts`, no Next.js e no worker; segredos e dados pessoais (senha, token, cookie, e-mail, documento, chave Pix) saem como `[omitido]`. Nada de `console.*` no servidor (exceção: o `Mailer` de console do desenvolvimento). `LOG_LEVEL` muda o nível; silencioso nos testes.
- **Correlação** (OB3): `withLogContext(campos, fn)` põe campos em toda linha de log dentro de `fn` (`AsyncLocalStorage` + `mixin` do pino). O dispatcher entrega cada handler com `eventId`, `eventType`, `aggregateId`, `handler` e `attempt`; Server Action ou rota que loga envolve o trabalho em `withRequestLog(headers, fn)` (`requestId` = `x-vercel-id` ou UUID). Fatos de negócio têm linha própria com mensagem estável em pt-BR e só ids e números (catálogo em [`docs/plano-observabilidade.md`](docs/plano-observabilidade.md#ob3-logs-com-contexto-e-correlação)); log fica em `application/` ou `infra/`, nunca em `domain/`. Consulta acima de 500 ms vira `consulta lenta` (`module: "db"`, sem os parâmetros).
- Erros de requisição (render, Server Action, rota) passam por `onRequestError` em `instrumentation.ts`: log (sem a query string) + Sentry. Sentry só com `SENTRY_DSN` (servidor e worker, `@sentry/node`) e `NEXT_PUBLIC_SENTRY_DSN` (navegador, carregado depois da página por import dinâmico para não pesar na vitrine); sem tracing e sem dados pessoais: `dataCollection: SENTRY_DATA_COLLECTION` e `beforeSend: scrubEvent` (`src/shared/telemetry.ts`) em todo `Sentry.init`. Versão (`release`) = commit, no Sentry e em toda linha de log; ambiente por `environmentOf`. Source maps do navegador só no build com `SENTRY_AUTH_TOKEN` (`withSentryConfig` no `next.config.ts`).
- Métricas da fila (`queueMetrics` de `src/shared/events`): prontos, em retry, dead letter, idade do pendente mais antigo e processados na última hora. O worker loga a cada minuto (aviso se houver dead letter) e responde `GET /metrics` em JSON na mesma porta do `/health`, só com `Authorization: Bearer $METRICS_TOKEN` (sem a variável, 404).
- `GET /health` do worker é profundo (`src/shared/health.ts`): 503 com o banco fora (`SELECT 1` em 2 s) ou sem batida há mais de 2 min (volta do loop ou handler concluído). O Render reinicia o worker depois de 60 s de falha. Os jobs fazem check-in `worker-jobs` no Sentry a cada ciclo. Monitores, alertas e roteiros: [`docs/operacao.md`](docs/operacao.md#monitoramento-e-alertas).
- Trilha de observabilidade (uptime, Sentry completo, logs persistentes no Better Stack, alertas por e-mail e Discord, `/adm/saude`): [`docs/plano-observabilidade.md`](docs/plano-observabilidade.md). Atualize esta seção a cada etapa entregue.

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

## Estado do sistema

- **MVP concluído e no ar** em https://pasterstick.com.br: site na Vercel (Hobby), worker no Render (Free, Web Service com `/health` e keepalive), banco no Supabase, arquivos no R2, e-mail pelo Resend, Mercado Pago e Melhor Envio em produção. As etapas 1 a 14 estão em [`docs/historico-mvp.md`](docs/historico-mvp.md).
- **Fase atual: plano de evolução** ([`plano.md`](plano.md)), em sprints: 1–2 segurança (o audit pendente, Dependabot, CodeQL, verificação de e-mail, recuperação de senha, backup), 3 e 5 observabilidade, 4 atendimento e conta, 6–7 avaliações, perguntas e recompra, 8 usabilidade medida, 9–10 resiliência e escala. **Sprint 1 entregue** (15/12/2026: audit, Dependabot, CodeQL, `SECURITY.md`, proteção da `master`); **sprint 2 entregue** (16/12/2026: `/metrics` com token, inventário das Server Actions, verificação de e-mail, "esqueci a senha", troca de segredos, retenção, modelo de ameaças, ASVS, CSP com nonce nas páginas sensíveis e ZAP ativo mensal; o backup ficou para uma sprint futura); sprint 3 com o código entregue (16/12/2026: `/health` profundo, Sentry com versão, source maps, ambiente e check-in, roteiros dos alertas), Sentry configurado, em aberto o Better Stack, o alerta de check-in e o teste proposital; **sprint 4 entregue** (19/12/2026: L7: arte no cadastro do produto e publicação só com a arte pronta; link "pular para o conteúdo"; AS5 e AS6: rate limit no upload e no pedido, `identity:reset-2fa --senha`; AS1, AS2 e AS4: senha vazada recusada, troca de senha e aparelhos conectados em `/conta/seguranca`; `/conta/dados` e `/conta/enderecos` da L2; AS3: avisos por e-mail de senha, e-mail, 2FA e dados de repasse trocados; L1: termos de uso e central de atendimento com protocolo); **sprint 5 em andamento** (OB3 entregue: logs com `requestId`, correlação pela fila, linhas de negócio e consultas lentas; U1 entregue: funil de compra sem cookie, contado por dia no banco e no painel do `/adm`). Decididos: Vercel Hobby por enquanto (Pro em validação de custos, V1), Better Stack, alertas por e-mail e Discord, domínio `pasterstick.com.br`.

Pendências do MVP:

- **Etapa 12** (teste físico do equipamento: Epson L3250, laminadora BOPP, ScanNCut SDX125): kit pronto em `/adm/producao/calibracao`; falta medir e registrar. Até lá vale a folha atual (D7); as margens medidas vão para `/adm/producao/folha`, sem código. Junto: confirmar as marcas de registro e `MEDIA_SETTINGS` ("a confirmar").
- **Arte em PDF no lote**: hoje imprime à parte (o `sharp` do worker não lê PDF; rasterizar pede dependência nova).
- **Configuração de SEO**: verificar o domínio no Google Search Console e enviar o `sitemap.xml`; conta no Merchant Center com o feed, o frete e a política de devolução.
- **Critérios de pronto do MVP**, a conferir e registrar em produção: compra real com Pix; pedido percorre o ciclo até ENVIADO com notificação a cada etapa; artista envia arte e a vê publicada; Lighthouse ≥ 90 na vitrine pelo PageSpeed Insights no domínio real.

### Pós-MVP (não implementar sem decisão)

Split automático de repasse, NF-e automática, brindes por faixa, combos, avaliações, WhatsApp/push, rastreio por webhook da transportadora, personalizados com arte do cliente, extração do primeiro módulo como serviço com troca do outbox por broker.

## Definição de Pronto

Toda tarefa:

- Código respeita as fronteiras de módulo e as regras deste arquivo.
- Testes da camada correspondente escritos e passando; cobertura não cai abaixo de 85%.
- **Verificação completa local antes de abrir ou atualizar o PR**, e antes de começar a implementação seguinte (para partir de base verde). Não basta rodar os testes da área: o CI não substitui esta etapa.
  1. `npx prettier --check .` e `npm run lint -- --max-warnings=0`;
  2. `npm run typecheck`;
  3. `npm run test:coverage` (unitários **e** integração, com Docker; cobertura ≥ 85%);
  4. `npm run build`;
  5. E2E **completo** contra esse build, com as variáveis do job `e2e` do `ci.yml` (`CI=1 AUTH_RATE_LIMIT=off PASSWORD_BREACH_CHECK=off MAIL_TRANSPORT=console SHIPPING_QUOTER=tabela PAYMENT_GATEWAY=simulado FILE_STORAGE=local npx playwright test`);
  6. telas novas ou alteradas medidas pela [rotina de desempenho](docs/desempenho.md#rotina-de-desempenho), no build de produção e com o ambiente descrito em [`docs/deploy.md`](docs/deploy.md).

  O resultado de cada passo (contagem de testes, métricas por tela) vai na descrição do PR; passo que não rodou é declarado com o motivo.

- Lint, typecheck, testes e build verdes no CI.
- Migrações geradas e revisadas quando o schema muda.
- Texto da interface em pt-BR, responsivo, usando a paleta e as fontes do projeto.
- Rotas protegidas com teste de autorização.
- `AGENTS.md` (regras transversais, comandos, decisões e [Estado do sistema](#estado-do-sistema)), o documento da área em `docs/regras/` e `.env.example` atualizados quando aplicável.
- Telas novas ou alteradas verificadas no Chrome DevTools (MCP) conforme a [rotina de desempenho](docs/desempenho.md#rotina-de-desempenho), com os resultados na descrição do PR.

## Rotina de desempenho

Telas novas ou alteradas são medidas no **build de produção** (nunca no `npm run dev`) com o Chrome DevTools MCP, emulando celular (Slow 4G, CPU 4x), antes do PR; o passo a passo, o cuidado com CLS de fonte e o Lighthouse (meta ≥ 90 em performance e acessibilidade na `/` e em `/adesivos`) estão em [`docs/desempenho.md`](docs/desempenho.md).

Metas (limiar "bom" do Google, medido na emulação acima):

| Métrica | Meta    | Observação                                                                               |
| ------- | ------- | ---------------------------------------------------------------------------------------- |
| LCP     | ≤ 2,5 s |                                                                                          |
| FCP     | ≤ 1,8 s |                                                                                          |
| CLS     | ≤ 0,1   |                                                                                          |
| TTFB    | ≤ 0,8 s | No Slow 4G ~560 ms são latência emulada; o tempo do servidor deve ficar abaixo de 100 ms |

Tela fora da meta não entra no PR sem correção ou justificativa registrada.

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->
