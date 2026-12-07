# Plano de desenvolvimento: MVP Paster Stick

> Documento vivo. Versão 0.2 (06/12/2026): recomendações da seção 2 aceitas, ORM alterado para TypeORM e gateway definido como Mercado Pago. As regras operacionais e as sprints estão em `AGENTS.md`.
>
> Versão 0.1 (05/12/2026). Define escopo, lógica de negócio, modelagem, arquitetura, estratégia de testes e pontos em aberto do MVP de e-commerce da Paster Stick.

## Sumário

1. [Visão geral](#1-visão-geral)
2. [Pontos faltantes e decisões em aberto](#2-pontos-faltantes-e-decisões-em-aberto)
3. [As três visões do sistema](#3-as-três-visões-do-sistema)
4. [Regras de negócio](#4-regras-de-negócio)
5. [Arquitetura](#5-arquitetura)
6. [Modelagem de domínio](#6-modelagem-de-domínio)
7. [Fila de eventos no monolito](#7-fila-de-eventos-no-monolito)
8. [Segurança e conformidade](#8-segurança-e-conformidade)
9. [Estratégia de testes](#9-estratégia-de-testes)
10. [Identidade visual e UX](#10-identidade-visual-e-ux)
11. [Roadmap em fases](#11-roadmap-em-fases)
12. [Fundamentação acadêmica e referências](#12-fundamentação-acadêmica-e-referências)

---

## 1. Visão geral

A Paster Stick produz adesivos com impressão de alta qualidade. O MVP transforma a landing page atual em uma plataforma com três frentes:

| Visão          | Path           | Público                     | Objetivo                                                                 |
| -------------- | -------------- | --------------------------- | ------------------------------------------------------------------------ |
| E-commerce     | `/clientzone`  | Clientes (fãs, compradores) | Comprar adesivos com o menor atrito possível e acompanhar pedidos        |
| Administrativa | `/adm`         | Equipe interna              | Controlar vendas, pedidos, produção, envio e curadoria de artes          |
| Artistas       | `/creatorzone` | Artistas parceiros          | Enviar artes para curadoria, gerir a vitrine própria e acompanhar vendas |

A landing atual (`/`) continua como porta de entrada institucional e manifesto ("Na era da IA, o que é humano vale ainda mais"), que é o posicionamento a ser mantido em todas as visões.

**Princípios norteadores**

- **Venda facilitada**: checkout curto, compra sem fricção, Pix como meio principal.
- **Segurança por padrão**: nenhum dado de cartão trafega ou é armazenado no nosso servidor.
- **Baixo acoplamento**: monolito modular cujos módulos se comunicam por eventos, para que cada visão possa ser extraída como serviço independente quando a demanda crescer.
- **Produção sob demanda**: só pedido **faturado** vira pedido de impressão.
- **Testes como requisito**, não como etapa final.

**Referência de negócio**: o [Nerd Stickers](https://nerdstickers.com.br/) é a base para regras de catálogo, preço e promoções. Elementos aproveitados no MVP: catálogo de stickers prontos com página "Por artista", programa de artistas com comissão por venda (o "Collab" deles), filtros e ordenação (mais vendidos, novidades, preço), descontos progressivos por quantidade, brindes por faixa de carrinho e acompanhamento (rastreio) de pedido. Personalizados com arte do próprio cliente e vendas B2B ficam **fora** do MVP (ver seção 2).

---

## 2. Pontos faltantes e decisões em aberto

Itens que o briefing não define e que bloqueiam ou influenciam o desenvolvimento. Cada um tinha uma **recomendação**; em 06/12/2026 todas foram **aceitas**, com os ajustes de T1 (Mercado Pago) e T3 (TypeORM).

### 2.1 Negócio

| #   | Ponto em aberto                                                                                    | Recomendação para o MVP                                                                                                                                                                                                                                                              |
| --- | -------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| N1  | **O que é "faturado"?** Pagamento aprovado ou nota fiscal (NF-e) emitida?                          | Faturado = pagamento confirmado **e** NF-e emitida. Enquanto não houver integração fiscal, a NF-e é registrada manualmente no `/adm` (número + chave).                                                                                                                               |
| N2  | **Modelo de comissão dos artistas** (percentual fixo, por produto, por faixa de volume?)           | Percentual fixo por artista (padrão 20% sobre o valor líquido do item), editável no `/adm`, gravado no item do pedido no momento da venda.                                                                                                                                           |
| N3  | **Repasse ao artista**: periodicidade, valor mínimo, meio (Pix?), retenção de impostos (PF/MEI/PJ) | Fechamento mensal, mínimo de R$ 50, pago por Pix manualmente no MVP; split automático em fase posterior.                                                                                                                                                                             |
| N4  | **Direitos sobre a arte**: licença não exclusiva? Prazo? O que acontece se o artista sair?         | Termo de licença não exclusiva aceito no envio de cada arte, com versão registrada. Saída do artista despublica os produtos em até 30 dias.                                                                                                                                          |
| N5  | **Personalizados com arte do cliente** (como no Nerd Stickers) entram no MVP?                      | Fora do MVP. O catálogo é composto por artes curadas (da casa e de parceiros).                                                                                                                                                                                                       |
| N6  | **Catálogo de produtos**: tamanhos, materiais, acabamentos e tabela de preço                       | Começar com 3 tamanhos (5, 8 e 12 cm no lado maior), 2 materiais (vinil fosco, vinil brilho) e 1 especial (holográfico). Preço por variante. Formatos: Quadrado 1:1, Retangular 3:4 (retrato ou paisagem) e Redondo; a arte segue a proporção do formato (ver AGENTS.md, Curadoria). |
| N7  | **Política de descontos**: progressivo por quantidade? Cupons? Brindes por faixa?                  | MVP: cupom (percentual/valor fixo) e desconto progressivo por quantidade de itens no carrinho. Brindes ficam para a fase 2.                                                                                                                                                          |
| N8  | **Frete**: transportadoras, frete grátis a partir de qual valor, retirada?                         | Cotação via agregador (ex.: Melhor Envio) com Correios PAC/SEDEX. Frete grátis a partir de um valor configurável.                                                                                                                                                                    |
| N9  | **Prazos de produção** (o Nerd Stickers mostra 3–12 dias em um lugar e 7–9 em outro; evitar isso)  | Uma única fonte de verdade: prazo de produção configurável no `/adm`, exibido igual no produto, carrinho e e-mail.                                                                                                                                                                   |
| N10 | **Política de troca, cancelamento e reembolso** (CDC, art. 49: arrependimento em 7 dias)           | Cancelamento livre até entrar em impressão; após isso, só por defeito. Arrependimento respeitado conforme CDC.                                                                                                                                                                       |
| N11 | **Venda internacional / multimoeda**                                                               | Fora do MVP: apenas BRL e entrega no Brasil.                                                                                                                                                                                                                                         |
| N12 | **Compra sem cadastro (guest checkout)?** O briefing pede criação de conta                         | Conta obrigatória, mas criada **dentro** do checkout (e-mail + senha ou link mágico), sem etapa separada. Ver justificativa na seção 10.                                                                                                                                             |

### 2.2 Técnico

| #   | Ponto em aberto                              | Recomendação                                                                                                                                                                                                                |
| --- | -------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| T1  | **Gateway de pagamento**                     | **Decidido: Mercado Pago** (Pix, cartão via Checkout Bricks com tokenização e parcelamento, boleto opcional). Implementado atrás de uma interface `PaymentGateway` para permitir troca.                                     |
| T2  | **Banco de dados**                           | PostgreSQL (transações ACID, `SELECT ... FOR UPDATE SKIP LOCKED` para a fila).                                                                                                                                              |
| T3  | **ORM / migrações**                          | **Decidido: TypeORM** com `EntitySchema` (sem decorators, domínio puro) e migrações versionadas; `synchronize` desligado.                                                                                                   |
| T4  | **Autenticação**                             | **Decidido (06/12/2026): Better Auth** com sessão em banco, e-mail/senha (Argon2id), link mágico e 2FA TOTP; papéis via RBAC próprio. Substitui o Auth.js, que segue em beta na v5 e não suporta sessão em banco com senha. |
| T5  | **Armazenamento de artes**                   | Object storage compatível com S3 (ex.: Cloudflare R2) com URLs assinadas e upload direto do navegador.                                                                                                                      |
| T6  | **E-mail transacional**                      | Provedor com API (ex.: Resend ou Amazon SES), templates em React Email.                                                                                                                                                     |
| T7  | **Hospedagem**                               | Precisa suportar um worker persistente para a fila (Vercel sozinha não basta). Opções: Railway/Render/Fly.io, ou Vercel + worker separado.                                                                                  |
| T8  | **Emissão de NF-e**                          | Fora do MVP como integração; registro manual (ver N1). Fase 3: integração com emissor (ex.: Focus NFe, eNotas).                                                                                                             |
| T9  | **Observabilidade**                          | Logs estruturados (pino), rastreamento de erros (Sentry), métricas da fila (tamanho, idade do evento mais antigo, falhas).                                                                                                  |
| T10 | **Stack atual exige Tailwind/UI libs? Não.** | Manter CSS puro com as variáveis de `app/globals.css`, conforme `AGENTS.md`.                                                                                                                                                |

### 2.3 Conflitos com convenções atuais

- `AGENTS.md` pede "o mínimo de código necessário". Banco, autenticação, pagamento e fila exigem dependências novas; cada uma deve ser justificada no PR que a introduz.
- O projeto ainda não tem framework de testes. A primeira tarefa técnica é configurá-lo (seção 9) junto com o CI (`.github/workflows/ci.yml`). Concluído no Sprint 0.

---

## 3. As três visões do sistema

### 3.1 E-commerce: `/clientzone`

**Público (sem login)**

- `/clientzone`: vitrine com destaques, novidades, mais vendidos e artistas em destaque.
- `/clientzone/produtos`: listagem com filtros (categoria, material, artista, faixa de preço) e ordenação (relevância, mais vendidos, novidades, menor/maior preço).
- `/clientzone/produtos/[slug]`: página do produto com variantes (tamanho, material), tabela de desconto por quantidade, prazo de produção e frete estimado por CEP.
- `/clientzone/artistas` e `/clientzone/artistas/[slug]`: **Artistas Parceiros**, uma página por artista com bio, redes e produtos.
- `/clientzone/carrinho`: carrinho persistido (cookie para anônimo, mesclado à conta no login).

**Autenticado (cliente)**

- `/clientzone/checkout`: endereço → frete → pagamento → confirmação, em uma única página com etapas.
- `/clientzone/conta/pedidos` e `/clientzone/conta/pedidos/[id]`: histórico, linha do tempo de status, código de rastreio.
- `/clientzone/conta/dados`, `/clientzone/conta/enderecos`, `/clientzone/conta/privacidade` (exportar/excluir dados, LGPD).

### 3.2 Administrativa: `/adm`

- **Painel**: vendas do dia/mês, ticket médio, pedidos por status, fila de impressão, artes aguardando curadoria.
- **Pedidos**: lista com filtros por status, busca, detalhe com linha do tempo de eventos, ações de transição (ver 4.2), registro de NF-e, cancelamento e reembolso.
- **Produção**: quadro (kanban) com as etapas de impressão. Só recebe pedidos faturados.
- **Expedição**: geração de etiqueta, registro de rastreio, marcação de envio.
- **Catálogo**: produtos, variantes, preços, categorias, cupons e regras de desconto.
- **Curadoria de artes**: fila de submissões dos artistas, aprovação, pedido de ajuste ou rejeição com motivo.
- **Artistas**: cadastro, comissão, extrato e repasses.
- **Clientes**: consulta (somente leitura no MVP), atendimento a solicitações LGPD.
- **Auditoria**: quem fez o quê e quando, para toda ação administrativa.

### 3.3 Artistas: `/creatorzone`

- **Onboarding**: cadastro, dados para repasse (CPF/CNPJ, chave Pix), aceite do termo de parceria.
- **Perfil público**: bio, avatar, banner, redes sociais (alimenta `/clientzone/artistas/[slug]`).
- **Submissão de artes**: upload do arquivo (validação de formato, resolução e tamanho), título, descrição, tags, sugestão de categorias, aceite da licença.
- **Minhas artes**: status de cada submissão, comentários da curadoria, reenvio após ajuste.
- **Vendas e repasses**: unidades vendidas por produto, comissão acumulada, histórico de repasses.

O tom da `/creatorzone` segue o manifesto atual (autenticidade, independência, arte humana).

---

## 4. Regras de negócio

### 4.1 Catálogo e preço

- **Produto** = uma arte publicada. **Variante** = combinação tamanho × material, com SKU e preço próprios.
- Valores monetários sempre em **centavos (inteiro)**, nunca `float`.
- O pedido grava um **snapshot** do item (nome, variante, preço unitário, comissão do artista) para que mudanças de catálogo não alterem pedidos passados.
- Produção sob demanda: não há estoque de produto acabado. Disponibilidade = produto publicado e variante ativa.
- Desconto progressivo por quantidade total de adesivos no carrinho (ex.: 10+ un. 10%, 20+ un. 15%), com faixas configuráveis.
- Cupons: percentual ou valor fixo, validade, limite de uso total e por cliente, valor mínimo de carrinho. No MVP, no máximo um cupom por pedido; não cumulativo com o progressivo se o negócio assim decidir (configurável).
- Selos: "Novo" (publicado há menos de N dias) e "Mais Vendido" (top N de vendas em 30 dias) são calculados, não marcados à mão. Usam a cor `--cta`.

### 4.2 Ciclo de vida do pedido

O pedido é uma **máquina de estados** explícita. Toda transição é validada no domínio, gravada em `order_status_history` e publica um evento.

```
                   ┌──────────────► CANCELADO ◄──────────────┐
                   │                                         │
CRIADO ──► AGUARDANDO_PAGAMENTO ──► PAGO ──► FATURADO ──► EM_PRODUCAO ──► PRONTO_PARA_ENVIO ──► ENVIADO ──► ENTREGUE
                   │                  │
                   └──► EXPIRADO      └──► REEMBOLSADO
```

| Transição                       | Quem dispara                           | Regra                                                                   |
| ------------------------------- | -------------------------------------- | ----------------------------------------------------------------------- |
| CRIADO → AGUARDANDO_PAGAMENTO   | Sistema, ao gerar cobrança             | Total recalculado no servidor; nunca confiar no valor vindo do cliente. |
| AGUARDANDO_PAGAMENTO → PAGO     | Webhook do gateway (verificado)        | Idempotente pelo ID do pagamento.                                       |
| AGUARDANDO_PAGAMENTO → EXPIRADO | Job agendado                           | Pix expira em 30 min, boleto em 3 dias úteis (configurável).            |
| PAGO → FATURADO                 | Admin (registro de NF-e) ou integração | Só aqui o pedido vira **pedido de impressão**.                          |
| FATURADO → EM_PRODUCAO          | Admin (quadro de produção)             | Cria `print_job` por item.                                              |
| EM_PRODUCAO → PRONTO_PARA_ENVIO | Admin                                  | Todos os `print_jobs` do pedido concluídos.                             |
| PRONTO_PARA_ENVIO → ENVIADO     | Admin                                  | Exige código de rastreio.                                               |
| ENVIADO → ENTREGUE              | Admin ou webhook da transportadora     |                                                                         |
| \* → CANCELADO                  | Cliente ou admin                       | Permitido até FATURADO; se pago, dispara reembolso.                     |
| PAGO/FATURADO → REEMBOLSADO     | Admin                                  | Estorno via gateway; registrado com motivo.                             |

**Toda mudança de status gera notificação ao cliente** (e-mail no MVP; WhatsApp/push em fase posterior), por meio do módulo de notificações consumindo eventos, nunca chamado diretamente pelo módulo de pedidos.

### 4.3 Produção (pedido de impressão)

- Criado **somente** a partir do evento `pedido.faturado`.
- Etapas do `print_job`: `NA_FILA → IMPRIMINDO → CORTE_E_ACABAMENTO → CONFERENCIA → CONCLUIDO` (com `FALHA` → volta para `NA_FILA` com motivo, para medir desperdício).
- Agrupamento por material/tamanho para otimizar a impressão em lote (ganho operacional; o quadro permite filtrar por material).
- A empresa é a única responsável por mover os estágios (briefing); clientes e artistas só visualizam.

### 4.4 Submissão e curadoria de artes

```
RASCUNHO ──► ENVIADA ──► EM_REVISAO ──► APROVADA ──► PUBLICADA ──► DESPUBLICADA
                              │  ▲
                              ▼  │
                     AJUSTES_SOLICITADOS
                              │
                              ▼
                          REJEITADA
```

- Validação automática no upload: PNG/PDF/SVG, até 50 MB, resolução mínima equivalente a 300 dpi no maior tamanho oferecido, fundo transparente quando aplicável.
- Checklist de curadoria no `/adm`: qualidade técnica, adequação à linha editorial, indícios de plágio ou violação de marca, conteúdo proibido. O briefing posiciona a marca como arte humana: o termo de envio deve declarar autoria humana e a curadoria deve poder recusar por suspeita de geração automatizada.
- Na aprovação, o admin define variantes e preço; a publicação cria o `Product` ligado ao artista.
- Cada transição notifica o artista com o comentário da curadoria.

### 4.5 Comissão e repasse

- No `pedido.faturado`, cada item com artista gera um lançamento `CREDITO_PENDENTE` no extrato do artista.
- Após o fim do prazo de arrependimento/entrega, vira `DISPONIVEL`. Cancelamento ou reembolso gera `ESTORNO`.
- O extrato é um **livro-razão (ledger) somente de inserção**: o saldo é derivado, nunca editado.

### 4.6 Conta e identidade

- Uma única tabela de usuários com **papéis**: `CLIENTE`, `ARTISTA`, `ADMIN`, `OPERADOR_PRODUCAO`. Um artista também pode comprar.
- Acesso por área: `/clientzone/conta/*` exige sessão; `/creatorzone/*` exige `ARTISTA` aprovado; `/adm/*` exige `ADMIN` ou `OPERADOR_PRODUCAO` (com permissões finas) e 2FA.

---

## 5. Arquitetura

### 5.1 Monolito modular

O ponto de partida é **um único app Next.js** organizado em módulos com fronteiras rígidas (bounded contexts, no vocabulário de DDD). A comunicação entre módulos acontece por:

1. **Eventos** (assíncrono, preferencial), via fila transacional (seção 7);
2. **API pública do módulo** (síncrono, apenas leitura ou quando a consistência imediata é obrigatória), exposta em `modules/<nome>/index.ts`.

Nenhum módulo acessa tabelas de outro. Isso é o que permite, no futuro, extrair cada visão como serviço (padrão _Strangler Fig_) trocando a implementação da fila por um broker (RabbitMQ, SQS, Kafka) sem reescrever o domínio.

```
┌──────────────────────── Next.js (App Router) ─────────────────────────┐
│  app/clientzone      app/creatorzone        app/adm        app/api/*   │
│        │                    │                  │         (webhooks)    │
│        ▼                    ▼                  ▼              │        │
│  ┌──────────── camada de aplicação (Server Actions / casos de uso) ──┐ │
│  │ catalog │ cart │ ordering │ payment │ production │ shipping │     │ │
│  │ creator │ curation │ payout │ notification │ identity │ audit    │ │
│  └───────────────────────────┬─────────────────────────────────────┘ │
│                              ▼                                        │
│                    outbox (Postgres) ──► worker ──► handlers          │
└───────────────────────────────────────────────────────────────────────┘
                PostgreSQL       Object storage       Gateway / E-mail / Frete
```

### 5.2 Estrutura de pastas proposta

```
app/
  page.tsx                      # landing atual
  clientzone/ ...               # vitrine, carrinho, checkout, conta
  creatorzone/ ...
  adm/ ...
  api/webhooks/payment/route.ts
  api/webhooks/shipping/route.ts
src/
  modules/
    <modulo>/
      domain/                   # entidades, value objects, máquinas de estado (TS puro, sem I/O)
      application/              # casos de uso (orquestram domínio + portas)
      infra/                    # EntitySchemas e repositórios TypeORM, adapters externos
      events.ts                 # contratos dos eventos publicados
      index.ts                  # API pública do módulo
  shared/
    events/                     # outbox, dispatcher, tipos base
    db/                         # cliente e schema
    auth/                       # sessão e RBAC
    money.ts
worker/
  index.ts                      # processo consumidor da fila
tests/
  e2e/                          # Playwright
```

- **Arquitetura hexagonal (portas e adaptadores)** dentro de cada módulo: o domínio não conhece TypeORM, Next.js nem o gateway.
- Fronteiras verificadas no lint (`no-restricted-imports` ou `eslint-plugin-boundaries`): `app/` só importa `modules/*/index.ts`; um módulo não importa o interior de outro.
- Server Components para leitura; Server Actions para mutações; `"use client"` só em carrinho, formulários e quadro de produção.
- O `proxy.ts` do Next.js (antigo middleware) protege `/clientzone/conta`, `/creatorzone` e `/adm` por papel; a checagem é **repetida** em cada caso de uso (defesa em profundidade).

### 5.3 Integrações externas

| Integração | Porta (interface) | Adapter MVP       | Observações                                        |
| ---------- | ----------------- | ----------------- | -------------------------------------------------- |
| Pagamento  | `PaymentGateway`  | Mercado Pago      | Webhook assinado, idempotência por `payment_id`    |
| Frete      | `ShippingQuoter`  | Melhor Envio      | Cotação no carrinho; etiqueta no `/adm`            |
| E-mail     | `Mailer`          | Resend / SES      | Disparado só por handlers de eventos               |
| Arquivos   | `FileStorage`     | S3/R2             | Upload direto com URL assinada, antivírus opcional |
| Fiscal     | `InvoiceIssuer`   | Manual (registro) | Integração na fase 3                               |

Cada adapter tem um **fake** em memória usado nos testes.

---

## 6. Modelagem de domínio

### 6.1 Contextos e agregados

| Contexto     | Agregados (raiz)                      | Invariantes principais                                                            |
| ------------ | ------------------------------------- | --------------------------------------------------------------------------------- |
| Identity     | `User`                                | E-mail único; papéis válidos; senha com hash Argon2id                             |
| Catalog      | `Product` (com `Variant`), `Category` | Produto publicado tem ao menos uma variante ativa; preço > 0                      |
| Pricing      | `Coupon`, `DiscountRule`              | Cupom dentro da validade e do limite de uso                                       |
| Cart         | `Cart`                                | Quantidade ≥ 1; só variantes ativas                                               |
| Ordering     | `Order` (com `OrderItem`)             | Transições só pela máquina de estados; total = soma dos itens − descontos + frete |
| Payment      | `Payment`                             | Um pagamento aprovado por pedido; webhook processado uma única vez                |
| Production   | `PrintJob`                            | Só existe para pedido faturado                                                    |
| Shipping     | `Shipment`                            | ENVIADO exige rastreio                                                            |
| Creator      | `ArtistProfile`                       | Slug único; dados de repasse válidos antes de receber                             |
| Curation     | `ArtworkSubmission`                   | Transições pela máquina de estados; licença aceita antes de ENVIADA               |
| Payout       | `LedgerEntry`, `Payout`               | Ledger só de inserção; repasse ≤ saldo disponível                                 |
| Notification | `Notification`                        | Uma notificação por (evento, destinatário): idempotente                           |
| Audit        | `AuditLog`                            | Imutável                                                                          |

### 6.2 Modelo relacional (núcleo)

```
users (id, email UNIQUE, password_hash, name, roles[], created_at, deleted_at)
addresses (id, user_id FK, cep, street, number, complement, district, city, uf, is_default)

artist_profiles (id, user_id FK UNIQUE, slug UNIQUE, display_name, bio, avatar_url,
                 social_links JSONB, commission_bps, payout_pix_key_enc, document_enc,
                 status [PENDENTE|ATIVO|SUSPENSO])

artwork_submissions (id, artist_id FK, title, description, tags[], file_key,
                     status, license_version, reviewer_id FK NULL, review_notes, created_at)
artwork_submission_history (id, submission_id FK, from_status, to_status, actor_id, note, at)

categories (id, slug UNIQUE, name, parent_id NULL)
products (id, slug UNIQUE, title, description, artist_id FK NULL, submission_id FK NULL,
          status [RASCUNHO|PUBLICADO|DESPUBLICADO], published_at)
product_categories (product_id, category_id)
variants (id, product_id FK, sku UNIQUE, size, material, price_cents, active)

coupons (id, code UNIQUE, type [PERCENT|FIXED], value, min_subtotal_cents,
         starts_at, ends_at, max_uses, max_uses_per_user, used_count)
discount_rules (id, min_quantity, percent_bps, active)

carts (id, user_id FK NULL, anonymous_token NULL, updated_at)
cart_items (cart_id FK, variant_id FK, quantity)

orders (id, number UNIQUE, user_id FK, status, subtotal_cents, discount_cents,
        shipping_cents, total_cents, coupon_code NULL, shipping_address JSONB (snapshot),
        invoice_number NULL, invoice_key NULL, created_at, version)
order_items (id, order_id FK, variant_id FK, product_title, variant_label,
             unit_price_cents, quantity, artist_id NULL, commission_bps)   -- snapshot
order_status_history (id, order_id FK, from_status, to_status, actor_id NULL, reason, at)

payments (id, order_id FK, provider, provider_payment_id UNIQUE, method [PIX|CARTAO|BOLETO],
          status, amount_cents, raw_payload JSONB, created_at)

print_jobs (id, order_item_id FK, status, operator_id NULL, failure_reason NULL, updated_at)
shipments (id, order_id FK, carrier, service, tracking_code, label_url, shipped_at, delivered_at)

ledger_entries (id, artist_id FK, order_item_id FK NULL, type [CREDITO_PENDENTE|DISPONIVEL|ESTORNO|REPASSE],
                amount_cents, created_at)            -- somente INSERT
payouts (id, artist_id FK, amount_cents, status, paid_at, proof_url)

outbox_events (id, type, aggregate_type, aggregate_id, payload JSONB, occurred_at,
               available_at, attempts, last_error, processed_at NULL)
processed_events (event_id, handler, processed_at, PRIMARY KEY (event_id, handler))

notifications (id, user_id FK, channel, template, event_id, status, sent_at,
               UNIQUE (event_id, user_id, template))
audit_logs (id, actor_id, action, entity_type, entity_id, before JSONB, after JSONB, ip, at)
```

**Decisões de modelagem**

- **Snapshots** em `order_items` e `orders.shipping_address`: o pedido é um documento histórico.
- **Concorrência otimista** (`orders.version`) para evitar que duas ações de admin atropelem uma à outra.
- **Dados sensíveis cifrados** em coluna (`*_enc`: CPF/CNPJ, chave Pix), com chave fora do banco.
- **Soft delete** apenas onde a LGPD e a contabilidade permitem; pedidos e ledger nunca são apagados (anonimiza-se o usuário).
- **Histórico de status** em tabela própria: base para a linha do tempo do cliente e para métricas (tempo médio por etapa).

---

## 7. Fila de eventos no monolito

### 7.1 Padrão: Transactional Outbox

O problema clássico: gravar o pedido e publicar o evento são duas operações; se uma falhar, o sistema fica inconsistente. Solução:

1. O caso de uso altera o agregado **e** insere o evento em `outbox_events` **na mesma transação**.
2. Um **worker** lê eventos pendentes com `SELECT ... FOR UPDATE SKIP LOCKED` (permite vários workers sem duplicar trabalho), entrega aos handlers e marca `processed_at`.
3. Falhas fazem retry com **backoff exponencial**; após N tentativas o evento vai para estado de **dead letter** e aparece no `/adm`.
4. Handlers são **idempotentes** (`processed_events` por `event_id + handler`), pois a entrega é _at-least-once_.

Alternativa pronta: `pg-boss` (fila sobre Postgres). Recomenda-se uma camada própria fina (`shared/events`) com uma interface `EventBus` para que a troca por RabbitMQ/SQS/Kafka na fase distribuída seja só um novo adapter.

### 7.2 Catálogo de eventos (v1)

| Evento                   | Publicado por | Consumidores                                                |
| ------------------------ | ------------- | ----------------------------------------------------------- |
| `usuario.cadastrado`     | Identity      | Notification (boas-vindas)                                  |
| `pedido.criado`          | Ordering      | Payment (gera cobrança), Notification                       |
| `pagamento.aprovado`     | Payment       | Ordering (→ PAGO)                                           |
| `pagamento.recusado`     | Payment       | Ordering, Notification                                      |
| `pedido.pago`            | Ordering      | Notification, Pricing (consome cupom)                       |
| `pedido.faturado`        | Ordering      | **Production** (cria print_jobs), Payout (crédito pendente) |
| `pedido.status_alterado` | Ordering      | Notification (todas as mudanças), Audit                     |
| `impressao.concluida`    | Production    | Ordering (→ PRONTO_PARA_ENVIO quando todos concluírem)      |
| `pedido.enviado`         | Shipping      | Ordering, Notification (com rastreio)                       |
| `pedido.cancelado`       | Ordering      | Payment (reembolso), Payout (estorno), Production           |
| `arte.enviada`           | Curation      | Notification (equipe), Audit                                |
| `arte.status_alterado`   | Curation      | Notification (artista)                                      |
| `arte.aprovada`          | Curation      | Catalog (cria produto em rascunho)                          |

Contrato de evento: `{ id (UUID), type, version, occurredAt, aggregateId, payload }`. Eventos são **versionados**; mudar o payload exige nova versão, nunca quebra da anterior.

### 7.3 Fluxo de ponta a ponta (compra)

1. Cliente finaliza o checkout → `Order` CRIADO, `pedido.criado` no outbox (mesma transação).
2. Payment cria a cobrança no gateway na mesma requisição do checkout (o QR Code não espera o worker) e publica `pagamento.criado` → pedido AGUARDANDO_PAGAMENTO; cliente vê QR Code Pix.
3. Gateway chama `/api/webhooks/payment` → assinatura validada → `Payment` atualizado → `pagamento.aprovado`.
4. Ordering → PAGO → e-mail "pagamento confirmado".
5. Admin registra NF-e → FATURADO → `pedido.faturado` → Production cria `print_jobs`; Payout lança crédito pendente.
6. Operador move os jobs no quadro → `impressao.concluida` → pedido PRONTO_PARA_ENVIO.
7. Admin gera etiqueta e informa rastreio → ENVIADO → e-mail com rastreio.

Essa sequência é uma **saga coreografada**: cada passo reage ao evento anterior e tem ação de compensação (cancelamento → reembolso → estorno de comissão).

---

## 8. Segurança e conformidade

- **PCI DSS**: checkout com tokenização do gateway (campos hospedados/SDK do provedor). Dados de cartão nunca tocam nosso servidor, o que mantém o escopo no nível mais simples (SAQ A).
- **Webhooks**: verificação de assinatura HMAC, checagem de timestamp contra replay, idempotência, e **consulta de confirmação** ao gateway antes de mudar status.
- **Preço calculado no servidor**: o cliente envia apenas `variantId` e quantidade.
- **OWASP Top 10 / ASVS**: validação de entrada com schemas (Zod) em toda Server Action e rota; proteção CSRF (nativa nas Server Actions); cabeçalhos de segurança (CSP, HSTS, `X-Content-Type-Options`); rate limit em login, cadastro, cupom e webhooks.
- **Autenticação**: hash Argon2id, bloqueio progressivo após falhas, 2FA (TOTP) obrigatório no `/adm`, sessões com cookie `HttpOnly`, `Secure`, `SameSite=Lax`.
- **Autorização**: RBAC checado no middleware **e** no caso de uso; testes de autorização para cada rota protegida (cliente não acessa pedido de outro cliente: IDOR).
- **Uploads**: validação de tipo pelo conteúdo (magic bytes), limite de tamanho, armazenamento privado com URL assinada de curta duração, sem servir arquivos do mesmo domínio da aplicação.
- **LGPD**: base legal por finalidade, consentimento para marketing separado, exportação e exclusão (anonimização) de dados pela conta, registro de operações, política de privacidade e de cookies, retenção mínima de dados fiscais conforme a lei.
- **CDC e Decreto 7.962/2013** (comércio eletrônico): identificação da empresa (CNPJ, endereço) no rodapé, resumo do pedido antes da confirmação, confirmação imediata do recebimento, canal de atendimento, direito de arrependimento.
- **Segredos** em variáveis de ambiente do provedor, nunca no repositório; `npm audit` e Dependabot no CI.
- **Auditoria** de toda ação administrativa em `audit_logs`.

---

## 9. Estratégia de testes

Cobertura de testes é requisito do MVP. A estratégia segue a **pirâmide de testes**: muitos testes rápidos de domínio, menos de integração, poucos de ponta a ponta.

| Camada                | Ferramenta                                   | O que cobre                                                                                                 | Meta                                 |
| --------------------- | -------------------------------------------- | ----------------------------------------------------------------------------------------------------------- | ------------------------------------ |
| Unitário (domínio)    | Vitest                                       | Máquinas de estado, cálculo de preço/desconto/frete grátis, comissão, validação de arte                     | ≥ 95% linhas e branches              |
| Testes de propriedade | fast-check                                   | Invariantes: total nunca negativo, desconto nunca maior que subtotal, transições inválidas rejeitadas       | Nos módulos de dinheiro              |
| Integração            | Vitest + Testcontainers (Postgres real)      | Repositórios, outbox + worker, idempotência de handlers, concorrência (`SKIP LOCKED`, `version`)            | ≥ 85% da camada de aplicação         |
| Contrato              | Vitest + payloads gravados do gateway        | Parsing e verificação de webhooks; contratos dos eventos versionados                                        | Todo evento e webhook                |
| Componentes           | Vitest + Testing Library                     | Carrinho, formulários de checkout e submissão de arte                                                       | Fluxos críticos                      |
| Ponta a ponta         | Playwright                                   | Compra completa com Pix simulado; curadoria de arte → publicação; pedido percorrendo todo o ciclo no `/adm` | Caminhos felizes + principais falhas |
| Acessibilidade        | `@axe-core/playwright`                       | WCAG 2.2 AA nas páginas principais                                                                          | Zero violações sérias                |
| Segurança             | Testes de autorização + OWASP ZAP (baseline) | IDOR, acesso por papel, cabeçalhos                                                                          | Toda rota protegida                  |
| Mutação (opcional)    | Stryker                                      | Qualidade dos testes do domínio                                                                             | Score ≥ 70% no domínio               |

**Regras de processo**

- Cobertura global mínima de **85%**, verificada no CI; o PR falha abaixo do limite.
- Toda regra de negócio nova chega com teste (TDD recomendado para domínio).
- CI (GitHub Actions, `.github/workflows/ci.yml`): lint → typecheck → unit → integração → build → E2E.
- Fakes em memória para cada porta externa; o E2E usa o sandbox do gateway ou um stub HTTP.
- O pre-commit (Husky + lint-staged) continua rodando lint e Prettier; testes rodam no CI para não travar o commit.

---

## 10. Identidade visual e UX

### 10.1 Identidade

- Todas as visões usam as variáveis de `app/globals.css` e as fontes definidas em `app/layout.tsx` (Space Grotesk 700 nos títulos, Plus Jakarta Sans 400/600 no corpo).
- Mapeamento de uso, seguindo `AGENTS.md`:
  - `--cta` (amarelo): **somente** ações de conversão ("Adicionar ao carrinho", "Finalizar compra", "Enviar arte") e selos "Novo"/"Mais Vendido".
  - `--primary`: links, foco, bordas ativas, títulos de destaque, etapa atual do status.
  - `--accent` (rosa): tags, descontos, badges do artista.
  - `--primary-dark`: footer, banners e cabeçalho do `/adm`.
  - `--surface` + `--border`: cards de produto, tabelas e painéis.
- Cada visão ganha uma diferença sutil no cabeçalho (ex.: selo "Creator" na `/creatorzone`, barra `--primary-dark` no `/adm`) para o usuário saber onde está, sem quebrar a identidade.
- Componentes reutilizáveis em CSS puro: botão, card, badge, tag, campo de formulário, tabela, linha do tempo de status, quadro kanban.
- Responsivo mobile-first: a maior parte das compras em e-commerce no Brasil é feita no celular.
- Contraste: o amarelo `--cta` exige texto `--text` (escuro) para atingir WCAG AA.

### 10.2 Diretrizes de UX baseadas em evidência

- **Checkout curto**: pesquisas de usabilidade (Baymard Institute) apontam cadastro obrigatório e checkout longo/complexo entre as principais causas de abandono. Por isso a conta é criada **dentro** do checkout, com o mínimo de campos, autopreenchimento de endereço por CEP e Pix em destaque.
- **Custo total cedo**: frete estimado já na página do produto e no carrinho; custos inesperados no final são a causa nº 1 de abandono nos mesmos estudos.
- **Confiança**: selos de pagamento seguro, CNPJ visível, política de troca clara, avaliações e contador de vendidos. Estudos sobre confiança no comércio eletrônico (Gefen, Karahanna & Straub, 2003; Kim, Ferrin & Rao, 2008) mostram que confiança percebida afeta diretamente a intenção de compra.
- **Heurísticas de Nielsen** no `/adm`: visibilidade do status do sistema (linha do tempo), prevenção de erros (confirmação em transições irreversíveis), reconhecimento em vez de memorização (filtros salvos, ações em lote).
- **Artistas como protagonistas**: página por artista com história e rosto, reforçando o manifesto de arte humana; a narrativa do criador é diferencial frente a catálogos genéricos.

---

## 11. Roadmap em fases

### Fase 0: Fundação (1–2 semanas)

- [ ] Vitest, Testing Library, Playwright e cobertura no CI
- [ ] PostgreSQL + TypeORM + migrações; Docker Compose para desenvolvimento
- [ ] Estrutura de módulos e regras de fronteira no ESLint
- [ ] `shared/events`: outbox, worker, retry, dead letter (com testes de integração)
- [ ] Better Auth + RBAC + proxy por área
- [ ] Kit de componentes CSS com a identidade visual

### Fase 1: Compra ponta a ponta (3–4 semanas)

- [ ] Catálogo (produtos, variantes, categorias) com cadastro pelo `/adm`
- [ ] Vitrine, listagem com filtros, página de produto em `/clientzone`
- [ ] Carrinho, cupom, desconto progressivo, cotação de frete
- [ ] Checkout com criação de conta, Pix e cartão (sandbox), webhooks
- [ ] Máquina de estados do pedido e área "Meus pedidos"
- [ ] Notificações por e-mail em cada mudança de status

### Fase 2: Operação e artistas (3–4 semanas)

- [ ] `/adm`: pedidos, faturamento (NF-e manual), quadro de produção, expedição, auditoria
- [ ] `/creatorzone`: onboarding, perfil, submissão de artes
- [ ] Curadoria no `/adm` e publicação de produtos de artistas
- [ ] "Artistas Parceiros" em `/clientzone`
- [ ] Ledger de comissão e extrato do artista
- [ ] Painel com indicadores básicos

### Fase 3: Pós-MVP

- [ ] Repasse automático (split de pagamento), emissão automática de NF-e
- [ ] Brindes por faixa de carrinho, combos, avaliações de produto
- [ ] Notificações por WhatsApp/push; rastreio automático por webhook da transportadora
- [ ] Personalizados com arte do cliente
- [ ] Extração do primeiro módulo como serviço (provável candidato: Notification ou Production) e troca do outbox por broker

**Critérios de pronto do MVP**: compra real em produção com Pix; pedido percorre todo o ciclo até ENVIADO com notificação a cada etapa; artista consegue enviar arte e vê-la publicada; cobertura ≥ 85% e E2E dos três fluxos verdes no CI; Lighthouse ≥ 90 em performance e acessibilidade na vitrine.

---

## 12. Fundamentação acadêmica e referências

### 12.1 Arquitetura e modelagem

- **Parnas, D. L. (1972).** _On the Criteria To Be Used in Decomposing Systems into Modules._ Communications of the ACM, 15(12). Base do ocultamento de informação que guia as fronteiras dos módulos.
- **Conway, M. E. (1968).** _How Do Committees Invent?_ Datamation. A estrutura do sistema tende a espelhar a da organização: as três visões correspondem a três públicos e, no futuro, a três times.
- **Evans, E. (2003).** _Domain-Driven Design: Tackling Complexity in the Heart of Software._ Addison-Wesley. Contextos delimitados, agregados e linguagem ubíqua (pedido, faturado, curadoria).
- **Vernon, V. (2013).** _Implementing Domain-Driven Design._ Addison-Wesley. Regras de tamanho de agregado e eventos de domínio.
- **Cockburn, A. (2005).** _Hexagonal Architecture (Ports and Adapters)._ Isolamento do domínio em relação a gateway, banco e framework.
- **Garcia-Molina, H. & Salem, K. (1987).** _Sagas._ ACM SIGMOD. Transações longas com compensação, base do fluxo pedido → pagamento → produção → envio.
- **Helland, P. (2007).** _Life beyond Distributed Transactions: an Apostate's Opinion._ CIDR. Idempotência e entidades como unidade de consistência, fundamentando handlers idempotentes.
- **Hohpe, G. & Woolf, B. (2003).** _Enterprise Integration Patterns._ Addison-Wesley. Mensageria, dead letter channel, consumidor idempotente.
- **Richardson, C. (2018).** _Microservices Patterns._ Manning. Transactional Outbox, sagas coreografadas e decomposição por subdomínio.
- **Kleppmann, M. (2017).** _Designing Data-Intensive Applications._ O'Reilly. Garantias de entrega, consistência e logs de eventos.
- **Fowler, M. (2004).** _StranglerFigApplication._ Estratégia de migração gradual do monolito para serviços.
- **van der Aalst, W. M. P. et al. (2003).** _Workflow Patterns._ Distributed and Parallel Databases, 14(1). Modelagem dos fluxos de pedido e curadoria como workflows com estados explícitos.

### 12.2 E-commerce

- **DeLone, W. H. & McLean, E. R. (2004).** _Measuring e-Commerce Success: Applying the DeLone & McLean Information Systems Success Model._ International Journal of Electronic Commerce, 9(1). Qualidade do sistema, da informação e do serviço como determinantes do sucesso; orienta os indicadores do painel.
- **Davis, F. D. (1989).** _Perceived Usefulness, Perceived Ease of Use, and User Acceptance of Information Technology._ MIS Quarterly, 13(3). Facilidade de uso percebida como motor de adoção, justificando o checkout curto.
- **Gefen, D., Karahanna, E. & Straub, D. W. (2003).** _Trust and TAM in Online Shopping: An Integrated Model._ MIS Quarterly, 27(1).
- **Pavlou, P. A. (2003).** _Consumer Acceptance of Electronic Commerce: Integrating Trust and Risk with the Technology Acceptance Model._ International Journal of Electronic Commerce, 7(3).
- **Kim, D. J., Ferrin, D. L. & Rao, H. R. (2008).** _A Trust-Based Consumer Decision-Making Model in Electronic Commerce._ Decision Support Systems, 44(2).
- **Baymard Institute.** Pesquisa contínua de usabilidade de checkout e taxa de abandono de carrinho (baymard.com/research). Base empírica para as decisões de checkout.

### 12.3 Administrativo e operação

- **Nielsen, J. (1994).** _10 Usability Heuristics for User Interface Design._ Guia de avaliação das telas do `/adm`.
- **Hammer, M. (1990).** _Reengineering Work: Don't Automate, Obliterate._ Harvard Business Review. Redesenhar o processo (produção sob demanda, só faturado vira impressão) antes de automatizá-lo.
- **Forsgren, N., Humble, J. & Kim, G. (2018).** _Accelerate._ IT Revolution. Métricas DORA e entrega contínua com testes automatizados.

### 12.4 Área de criação (plataforma de artistas)

- **Rochet, J.-C. & Tirole, J. (2003).** _Platform Competition in Two-Sided Markets._ Journal of the European Economic Association, 1(4). A Paster Stick é um mercado de dois lados (artistas ↔ fãs).
- **Parker, G., Van Alstyne, M. & Choudary, S. P. (2016).** _Platform Revolution._ W. W. Norton. Curadoria como mecanismo de qualidade da plataforma.
- **Hagiu, A. & Wright, J. (2015).** _Multi-Sided Platforms._ International Journal of Industrial Organization, 43.
- **Bhargava, H. K. (2022).** _The Creator Economy: Managing Ecosystem Supply, Revenue Sharing, and Platform Design._ Management Science, 68(7). Desenho de comissão e repasse para criadores.

### 12.5 Qualidade e segurança

- **Cohn, M. (2009).** _Succeeding with Agile._ Addison-Wesley. Pirâmide de testes.
- **Beck, K. (2002).** _Test-Driven Development: By Example._ Addison-Wesley.
- **OWASP.** _Top 10_ (2021) e _Application Security Verification Standard (ASVS) 4.0_.
- **PCI Security Standards Council.** _PCI DSS v4.0_ e _SAQ A_.
- **Lei 13.709/2018 (LGPD)**, **Lei 8.078/1990 (CDC)** e **Decreto 7.962/2013** (comércio eletrônico).
- **W3C.** _Web Content Accessibility Guidelines (WCAG) 2.2._
