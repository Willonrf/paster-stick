# Trilha de observabilidade em produção

> Detalhe da trilha **OB** do [plano de evolução](../plano.md), que define a ordem das sprints. Versão 0.4 (16/12/2026): código da OB1 e da OB2 entregue na sprint 3; a configuração dos painéis (Better Stack, alertas do Sentry, Discord) segue o roteiro de [`operacao.md`](operacao.md#monitoramento-e-alertas).
>
> Versão 0.3 (15/12/2026): movido de `plano.md` para cá; O1 ganhou a ressalva dos termos do Hobby.
>
> Versão 0.2 (15/12/2026): decisões O1, O2, O3 e O6 tomadas (Vercel Hobby, Better Stack, alertas por e-mail e Discord, `pasterstick.com.br`).
>
> Versão 0.1 (15/12/2026). Plano da fase seguinte ao MVP. O MVP já está no ar: site na Vercel (Hobby), worker no Render (plano gratuito), banco no Supabase, arquivos no R2 e domínio próprio (`pasterstick.com.br`). As regras que guiam o código continuam no `AGENTS.md`, que prevalece em caso de conflito. O plano do MVP (justificativas, modelo relacional e referências) foi movido para [`docs/plano-mvp.md`](plano-mvp.md).

## Sumário

1. [Objetivo](#1-objetivo)
2. [O que já existe](#2-o-que-já-existe)
3. [Lacunas](#3-lacunas)
4. [Decisões](#4-decisões)
5. [Metas de serviço (SLOs)](#5-metas-de-serviço-slos)
6. [Arquitetura alvo](#6-arquitetura-alvo)
7. [Etapas](#7-etapas)
8. [Alertas](#8-alertas)
9. [Privacidade e LGPD](#9-privacidade-e-lgpd)
10. [Custos](#10-custos)
11. [Definição de Pronto da fase](#11-definição-de-pronto-da-fase)

---

## 1. Objetivo

Hoje, se algo quebra em produção, é provável que a gente só descubra por um cliente reclamando. A meta desta fase é **descobrir antes do cliente** e conseguir **explicar o que aconteceu** em poucos minutos, sem acesso ao servidor (o plano gratuito do Render não tem shell e a Vercel guarda pouco log).

A observabilidade precisa responder, a qualquer momento, a estas perguntas:

| #   | Pergunta                                                                   | Hoje                                        |
| --- | -------------------------------------------------------------------------- | ------------------------------------------- |
| P1  | A loja está no ar e rápida para o cliente?                                 | Só medindo à mão (Lighthouse, DevTools)     |
| P2  | O cliente consegue pagar? O Pix pago virou PAGO?                           | Só abrindo o pedido no `/adm`               |
| P3  | O worker está vivo e a fila anda?                                          | Log a cada minuto, retido por poucos dias   |
| P4  | Algum evento parou na dead letter?                                         | Só entrando em `/adm/fila`                  |
| P5  | Os e-mails estão saindo e chegando?                                        | Não sabemos se chegam (bounce, spam)        |
| P6  | Que erro o cliente viu, em que tela, depois de qual deploy?                | Sentry sem versão e com stack minificada    |
| P7  | O que aconteceu com o pedido #1042 entre o checkout e o envio?             | Histórico no banco; log espalhado e efêmero |
| P8  | Algum pedido está parado além do prazo (N9)?                               | Ninguém avisa                               |
| P9  | As integrações (Mercado Pago, Melhor Envio, Resend, R2) estão respondendo? | Só pelo erro quando o cliente usa           |

Princípios:

- **Alerta acionável ou nenhum alerta.** Cada alerta tem dono, limiar e um roteiro do que fazer (`docs/operacao.md`). Alerta que ninguém resolve vira ruído e passa a ser ignorado.
- **Sem dado pessoal na telemetria.** As regras de redação de log e de Sentry que já existem continuam valendo (ver [Privacidade](#9-privacidade-e-lgpd)).
- **Custo zero enquanto der.** Usar os planos gratuitos e o que já está no projeto (pino, Sentry, outbox) antes de qualquer dependência nova. Cada dependência nova é justificada no PR, como manda o `AGENTS.md`.
- **Sem peso na vitrine.** Nada de SDK novo no carregamento da loja. A meta do Lighthouse (≥ 90) continua valendo.

## 2. O que já existe

| Peça                 | Onde                                        | O que faz                                                                                                            |
| -------------------- | ------------------------------------------- | -------------------------------------------------------------------------------------------------------------------- |
| Logs estruturados    | `src/shared/log.ts` (pino)                  | JSON por linha, `service` (`web`/`worker`), `env`, `module`; redação de senha, token, e-mail, documento, Pix         |
| Erros de requisição  | `instrumentation.ts` (`onRequestError`)     | Log + Sentry para render, Server Action e rota                                                                       |
| Sentry               | servidor, navegador (import tardio), worker | Só erros, `tracesSampleRate: 0`, ativo só com DSN                                                                    |
| Métricas da fila     | `src/shared/events/metrics.ts`              | Prontos, em retry, dead letter, idade do mais antigo, processados na última hora; log a cada minuto e `GET /metrics` |
| Health do worker     | `worker/index.ts`                           | `GET /health` sempre 200 (usado pelo Render e pelo keepalive)                                                        |
| Keepalive            | `.github/workflows/keepalive-worker.yml`    | Chama o `/health` a cada 10 min para o Render gratuito não hibernar                                                  |
| Checagem do ambiente | `src/shared/env-check.ts`                   | Variáveis obrigatórias na partida do worker e no `npm run env:check`                                                 |
| Dados de operação    | `/adm`, `/adm/fila`, `/adm/auditoria`       | Painel de vendas, dead letter, auditoria imutável                                                                    |

## 3. Lacunas

1. **Logs somem rápido e ficam separados.** Na Vercel, o log de runtime fica guardado por 1 hora no Hobby e 1 dia no Pro, e o log drain é só para o Pro. No Render, a retenção depende do plano do workspace (7 dias no Hobby). Não dá para buscar um pedido nos logs do site e do worker ao mesmo tempo.
2. **Ninguém é avisado.** Dead letter, worker parado, site fora do ar e webhook recusado não geram alerta. O keepalive não é monitoramento: o cron do GitHub Actions atrasa ou pula execuções, e uma falha só aparece como workflow vermelho.
3. ~~**O `/health` mente.**~~ Resolvido na sprint 3: 503 com o banco fora ou o worker em silêncio há mais de 2 min (OB1).
4. ~~**O `/metrics` é público.**~~ Resolvido na sprint 2 (adiantado da OB1): exige `Authorization: Bearer $METRICS_TOKEN`; sem a variável, responde 404.
5. **O Sentry está pela metade.** Código resolvido na sprint 3 (OB2: versão, source maps, ambiente, check-in dos jobs); faltam as regras de alerta, configuradas no painel. Ele não registra a versão do código nem os source maps, então a stack do navegador sai minificada e não dá para saber qual deploy introduziu o erro. O worker fixa `environment` em `production`. Os jobs do worker (expiração de pedidos, liberação de comissões) não fazem check-in, e não há regra de alerta configurada.
6. **Pouco log, e sem correlação.** Só 8 arquivos chamam `loggerFor`. Transições de pedido, pagamento aprovado, compra de etiqueta, geração de derivados, arquivos do lote e envio de e-mail não deixam rastro de sucesso. Não há id de requisição, e o log do handler não traz o `aggregateId` (o pedido).
7. **Não há dados de campo.** As Web Vitals só existem nas medições manuais da rotina de desempenho. O celular real do cliente, em rede real, nunca é medido.
8. **Consultas lentas são invisíveis.** O `DataSource` não registra consultas acima de um limite.
9. **Falta a visão de negócio em tempo quase real.** Não medimos a taxa de aprovação do cartão, o Pix gerado que expirou sem pagamento, o pedido parado em PAGO sem NF-e nem a etiqueta pendente.
10. **O e-mail sai, mas não sabemos se chega.** Bounces e reclamações de spam do Resend não voltam para o sistema.

## 4. Decisões

### Tomadas

| #   | Decisão                    | Escolha (15/12/2026)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        | Afeta    |
| --- | -------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------- |
| O1  | Plano da Vercel            | **Hobby** (log de runtime por 1 h, sem log drain). O site envia os próprios logs ao Better Stack pelo código (OB4). Migrar para o Pro só se o volume pedir; aí o log drain nativo substitui o envio próprio. **Ressalva**: os termos da Vercel restringem o Hobby a uso pessoal e não comercial (a confirmar no texto vigente); a mudança para o Pro está na validação de custos da operação (V1 do [plano](../plano.md#4-decisões)). Até lá, fica o Hobby, e a OB4 é feita de forma que o envio próprio saia sem retrabalho se o Pro vier. | OB4      |
| O2  | Onde guardar e buscar logs | **Better Stack**: logs dos dois serviços (syslog do Render para o worker, ingestão HTTP para o site), monitores de disponibilidade e, se couber no gratuito, a página de status. Conferir os limites do plano gratuito (volume, retenção, número de monitores) ao criar a conta e registrar aqui.                                                                                                                                                                                                                                           | OB1, OB4 |
| O3  | Canal de alerta            | **E-mail e Discord** (webhook num canal privado da equipe, `#alertas`). Crítico e Alto vão para os dois; Médio e Baixo só para o e-mail e para o resumo diário. A URL do webhook do Discord é segredo: fica só nos painéis do Better Stack e do Sentry (e numa variável do worker, se a OB5 enviar direto), nunca no repositório. WhatsApp fica fora (pós-MVP, `AGENTS.md`).                                                                                                                                                                | OB1, OB5 |
| O6  | Domínio                    | **`pasterstick.com.br`** (o `BETTER_AUTH_URL` de produção). Os monitores e a checagem sintética usam `https://pasterstick.com.br`.                                                                                                                                                                                                                                                                                                                                                                                                          | OB1, OB7 |

### Em aberto

A recomendação está em negrito; vale a recomendação se nada for decidido até a etapa que depende dela.

| #   | Decisão             | Opções                                                                                                                                                                                                           | Afeta |
| --- | ------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----- |
| O4  | Web Vitals de campo | **Coleta própria** (`useReportWebVitals` → rota → log, sem dependência e sem peso na vitrine) ou Vercel Speed Insights (pronto, mas cota limitada no Hobby e script a mais na loja).                             | OB6   |
| O5  | Tracing             | **Fora por enquanto**: com logs correlacionados e Sentry completo, as perguntas P1–P9 têm resposta. Reavaliar se surgir lentidão sem causa clara (Sentry com amostragem baixa só no servidor, ou OpenTelemetry). | —     |

## 5. Metas de serviço (SLOs)

Medidas mensais e de propósito modestas para o primeiro trimestre. São revisadas com dados reais depois de 30 dias da OB5.

| Indicador                                    | Meta                                 | Fonte                     |
| -------------------------------------------- | ------------------------------------ | ------------------------- |
| Loja no ar (`/` e `/adesivos` respondem 2xx) | ≥ 99,5%                              | Uptime externo (OB1)      |
| Worker vivo (`/health` saudável)             | ≥ 99%                                | Uptime externo (OB1)      |
| Pagamento aprovado → pedido PAGO             | p95 ≤ 2 min                          | Log do handler (OB3)      |
| Evento mais antigo pendente na fila          | < 5 min                              | `queueMetrics` (OB1, OB5) |
| Dead letter                                  | 0 eventos abertos > 1 h              | `queueMetrics` (OB1)      |
| Erros 5xx no site                            | < 1% das requisições                 | Logs (OB4)                |
| E-mail transacional entregue                 | ≥ 98%                                | Webhook do Resend (OB7)   |
| Web Vitals de campo, p75 no celular          | LCP ≤ 2,5 s, CLS ≤ 0,1, INP ≤ 200 ms | RUM (OB6)                 |

## 6. Arquitetura alvo

```mermaid
flowchart LR
  subgraph Navegador
    B[Loja / adm / creatorzone]
  end
  subgraph Vercel
    W[Next.js<br/>pino + Sentry]
    V[/api/vitals/]
  end
  subgraph Render
    K[Worker<br/>pino + Sentry<br/>/health · /metrics]
  end
  DB[(Supabase<br/>outbox · heartbeats)]
  L[(Better Stack<br/>logs)]
  S[(Sentry<br/>erros · crons · alertas)]
  U[Better Stack<br/>uptime]
  A[Alertas<br/>e-mail · Discord]

  B -- erros --> S
  B -- web vitals --> V --> W
  W -- envio em lote --> L
  K -- log stream syslog --> L
  W & K -- exceções --> S
  K -- check-in a cada ciclo --> S
  K <--> DB
  W <--> DB
  U -- GET / , /health --> W & K
  U & S & L --> A
```

- **Logs**: o mesmo formato JSON do pino nos dois serviços, com `service`, `release`, `module` e os ids de correlação ([OB3](#ob3-logs-com-contexto-e-correlação)). O worker usa o log stream do Render (syslog, disponível no plano gratuito). O site envia em lote pelo próprio código enquanto estiver no Hobby (O1).
- **Erros**: o Sentry continua sendo o lugar das exceções, agora com versão, source maps e check-ins dos jobs.
- **Saúde**: o uptime externo consulta a loja e o `/health` do worker, que passa a conferir o banco e o último ciclo da fila.
- **Negócio**: uma tela `/adm/saude` monta os números que só o banco sabe (fila, pagamentos, pedidos parados) pelas APIs públicas dos módulos, no mesmo padrão do painel do `/adm`.

## 7. Etapas

Ordenadas por valor e custo: primeiro saber que caiu, depois saber por quê. Cada etapa é um PR (ou poucos), segue a [Definição de Pronto](../AGENTS.md#definição-de-pronto) e atualiza a seção Observabilidade do `AGENTS.md`.

| #   | Etapa                                              | Código | Configuração | Depende de  |
| --- | -------------------------------------------------- | ------ | ------------ | ----------- |
| OB1 | Saúde verdadeira e uptime com alerta               | Pouco  | Sim          | O2, O3, O6  |
| OB2 | Sentry completo (versão, source maps, crons)       | Pouco  | Sim          | —           |
| OB3 | Logs com contexto e correlação                     | Médio  | Não          | —           |
| OB4 | Logs guardados e pesquisáveis                      | Pouco  | Sim          | O1, O2, OB3 |
| OB5 | Saúde do negócio: `/adm/saude` e alertas do worker | Médio  | Não          | OB1         |
| OB6 | Web Vitals de campo                                | Pouco  | Não          | O4, OB4     |
| OB7 | Integrações: e-mail entregue e chamadas externas   | Médio  | Sim          | OB3         |

### OB1. Saúde verdadeira e uptime com alerta

**Estado (16/12/2026):** código entregue na sprint 3 (`src/shared/health.ts`). A batida conta também cada handler concluído (`onProgress` do dispatcher), para um lote longo não parecer travado; como o Render reinicia depois de 60 s de `/health` falhando, um worker travado se recupera sozinho. Os monitores do Better Stack e a decisão do keepalive estão em [`operacao.md`](operacao.md#monitoramento-e-alertas) (o keepalive fica até o monitor completar uma semana sem falso alarme).

**Por quê:** P1, P3 e P4 são as perguntas mais urgentes, e quase tudo aqui é configuração.

Código:

- `/health` do worker passa a ser **profundo**: `SELECT 1` no banco (com timeout de 2 s) e a idade do último ciclo do loop da fila (guardada em memória a cada iteração). Responde 503 se o banco não responde ou se o último ciclo tem mais de 2 min. O corpo continua vazio (sem detalhe para quem não é da equipe).
- `/metrics` exige `Authorization: Bearer <METRICS_TOKEN>` (comparação em tempo constante); sem a variável, fica desligado em produção. `METRICS_TOKEN` entra no `env-check` do worker como opcional e no `.env.example`.
- Testes: unidade da decisão saudável/doente (função pura), integração do `/health` com o banco parado.

Configuração (Better Stack):

- Monitores HTTP a cada 1–3 min, a partir de pelo menos duas regiões: `https://pasterstick.com.br/` (espera o texto do manifesto), `https://pasterstick.com.br/adesivos`, `https://<worker>/health`.
- Monitor por palavra-chave no `/sitemap.xml` (o sitemap lê o banco: se cair, o banco ou o pooler caíram).
- Política de alerta por e-mail e Discord (O3): avisa após 2 falhas seguidas e avisa também quando volta.
- O keepalive do GitHub continua (ele impede a hibernação). Se o monitor de uptime já consultar o `/health` a cada 10 min ou menos, o keepalive pode sair (decidir na OB1).
- Opcional: página de status pública (`status.pasterstick.com.br`), se o fornecedor oferecer no gratuito.

Pronto quando: derrubar o worker (ou apontá-lo para um banco inexistente, num serviço de teste) dispara o alerta em até 5 min e o alerta de volta chega sozinho.

### OB2. Sentry completo

**Estado (16/12/2026):** código entregue na sprint 3. O SDK 11 trocou o `sendDefaultPii` pelo `dataCollection`, cujo padrão coleta quase tudo; ele foi fechado em `SENTRY_DATA_COLLECTION` (`src/shared/telemetry.ts`). O `withSentryConfig` só liga com `SENTRY_AUTH_TOKEN` (sem envio, o SDK deixaria os `.map` no bundle publicado), sem a lista de rotas no bundle. As tags por pedido (`orderNumber`) e o `user.id` ficam para a OB3, que traz a correlação. Faltam as regras de alerta, no painel.

**Por quê:** P6. Erro sem versão e sem stack legível custa horas.

- **Versão** (`release`) em todos os lugares: no site, `VERCEL_GIT_COMMIT_SHA`; no worker, `RENDER_GIT_COMMIT`. A mesma versão entra no `base` do pino (`release`), para cruzar log com erro.
- **Source maps** enviados no build da Vercel com o plugin do `@sentry/nextjs` (`withSentryConfig` no `next.config.ts`), usando `SENTRY_AUTH_TOKEN` **só no build** e apagando os mapas do bundle publicado. Conferir que o import tardio do navegador continua e que o Lighthouse não cai.
- **Ambiente**: o worker passa a usar `SENTRY_ENVIRONMENT` com padrão no `NODE_ENV`, não `production` fixo; preview da Vercel vira `preview`.
- **Contexto sem dado pessoal**: `sendDefaultPii: false`, `beforeSend` que reaproveita a lista de chaves sensíveis do `log.ts`, `user.id` (UUID) e nada de e-mail ou IP; tags `module`, `handler`, `eventType` e `orderNumber` quando houver.
- **Crons**: check-in no Sentry a cada ciclo do job de 1 min (expiração de pedidos + liberação de comissões), com margem de 5 min. Se o worker parar, o Sentry avisa sem depender do uptime.
- **Regras de alerta**: issue nova em produção; issue que volta depois de resolvida; mais de 20 eventos da mesma issue em 1 h; check-in perdido.
- Testes: unidade do `beforeSend` (nenhuma chave sensível sobrevive) e da escolha de versão e ambiente.

### OB3. Logs com contexto e correlação

**Estado (27/12/2026):** entregue na sprint 5. Em vez de passar um logger filho de mão em mão, a correlação usa `AsyncLocalStorage` (`withLogContext` em `src/shared/log.ts`, lida pelo `mixin` do pino): toda linha dentro de uma entrega da fila ou de uma requisição envolvida, de qualquer módulo, sai com os campos, sem mudar o contrato dos eventos nem a assinatura dos casos de uso. O dispatcher envolve cada handler com `eventId`, `eventType`, `aggregateId`, `handler` e `attempt`; o `onError` recebe a tentativa. `withRequestLog(headers, …)` põe o `requestId` (`x-vercel-id` ou UUID) no webhook de pagamento, no checkout, no pagamento e na expedição; o `onRequestError` loga o mesmo id. As linhas do catálogo saem depois do commit quando o caso de uso controla a transação (pagamento) e dentro dela nos demais (status do pedido, handlers): se a transação desfizer, o erro aparece logo em seguida. `etiqueta comprada` traz em `step` o passo de onde a tentativa partiu (`inicio`, `no_carrinho`, `paga`) e, em `mode`, simulado, sandbox ou produção; `e-mail enviado` não tem `template`: o `handler` do contexto identifica o modelo. Consultas acima de 500 ms viram `consulta lenta` (`src/shared/db/query-logger.ts`, consulta cortada em 2.000 caracteres, sem parâmetros). O `user.id` no Sentry continua para depois: o `onRequestError` não tem a sessão, e lê-la ali custaria uma consulta por erro.

**Por quê:** P2 e P7. Sem uma chave comum, não dá para seguir um pedido entre o site, o webhook e o worker.

- **Id de requisição**: no site, o `x-vercel-id` (ou um UUID, se faltar) num logger de requisição (`requestLogger(headers)` em `src/shared/log.ts`), usado pelas Server Actions e rotas que já logam.
- **Correlação pela fila**: o dispatcher cria, para cada entrega, um logger filho com `eventId`, `eventType`, `aggregateId` e `handler`, e o passa no contexto do handler (sem mudar o contrato dos eventos). O log de "handler falhou" ganha `attempt` e `aggregateId`.
- **Catálogo de linhas de log de negócio**: mensagens estáveis, em pt-BR, com campos fixos, uma por fato relevante. Primeira leva:

  | Mensagem                    | Onde            | Campos                                              |
  | --------------------------- | --------------- | --------------------------------------------------- |
  | `pedido criado`             | ordering        | `orderId`, `number`, `totalCents`, `items`          |
  | `pedido mudou de status`    | ordering        | `orderId`, `from`, `to`, `actor` (tipo, não e-mail) |
  | `cobrança criada`           | payment         | `orderId`, `method`, `providerPaymentId`            |
  | `webhook recebido`          | rota do webhook | `topic`, `providerPaymentId`, `valid` (assinatura)  |
  | `pagamento mudou de status` | payment         | `orderId`, `status`, `latencyMs` desde a criação    |
  | `etiqueta comprada`         | shipping        | `orderId`, `step`, `mode` (simulado/sandbox/real)   |
  | `e-mail enviado`            | notification    | `template`, `eventId` (sem destinatário)            |
  | `derivados gerados`         | curation        | `submissionId`, `ms`                                |
  | `arquivos do lote gerados`  | production      | `batchId`, `sheets`, `ms`                           |

  O `pagamento mudou de status` com `latencyMs` é a base do SLO "aprovado → PAGO".

- **Consultas lentas**: `maxQueryExecutionTime` (500 ms) no `DataSource` com um logger do TypeORM que escreve no pino (`module: "db"`, a consulta sem os parâmetros).
- **Nível por ambiente**: `info` em produção; `debug` só por variável, nunca fixo.
- Regras: o domínio continua puro (o log fica em `application/` e `infra/`, nunca em `domain/`); nada de `console.*`; o teste de redação (`log.test.ts`) cobre as chaves novas.
- Testes: unidade do logger de requisição e do logger filho do dispatcher; integração do dispatcher conferindo que o `aggregateId` chega ao handler.

### OB4. Logs guardados e pesquisáveis

**Por quê:** P7 e o SLO de 5xx. Log de 1 hora não serve para investigar a reclamação de ontem.

- **Worker**: log stream do Render (syslog com TLS) para o Better Stack. É só configuração no painel.
- **Site, no Hobby (O1)**: um destino do pino que acumula as linhas da requisição e envia em lote, por HTTP, ao Better Stack, disparado com `after()` do Next.js para não atrasar a resposta e para não perder linhas quando a função congela. Falha no envio nunca derruba a requisição (só vai para o log local). O token de ingestão entra como `LOG_INGEST_URL`/`LOG_INGEST_TOKEN` (opcionais; `env-check` avisa se faltarem em produção).
- **Site, no Pro**: log drain nativo da Vercel e o destino próprio sai.
- **Retenção**: 30 dias (o suficiente para investigar e para o arrependimento de 7 dias); nada além disso sem motivo.
- **Buscas salvas** no fornecedor: por `orderId`, erros por `module` e `release`, webhooks com assinatura inválida, consultas lentas.
- CSP: nenhuma origem nova no navegador (o envio sai do servidor).
- Testes: unidade do destino em lote (agrupa, respeita o limite de tamanho, engole a falha de rede).

### OB5. Saúde do negócio: `/adm/saude` e alertas do worker

**Por quê:** P2, P4 e P8, que só o banco responde. Uptime verde com Pix sem confirmar ainda é incidente.

- **Pulso do worker**: tabela `worker_heartbeats` (uma linha por processo: `name`, `last_tick_at`, `release`, `details jsonb` com as métricas da fila). O worker grava a cada minuto, e o site lê para mostrar se o worker está vivo, mesmo sem acesso à rede do Render.
- **`/adm/saude`** (ADMIN e OPERADOR_PRODUCAO leem; só contagens, sem dado pessoal), montada pelas APIs públicas dos módulos, como o painel do `/adm`:
  - worker: último pulso, versão, fila (prontos, retry, dead letter, mais antigo);
  - pagamentos nas últimas 24 h: criados, aprovados, recusados, expirados, por meio (Pix/cartão) e taxa de aprovação do cartão (`payment`);
  - pedidos parados: PAGO sem NF-e há mais de 1 dia útil, FATURADO sem impressão há mais do prazo de produção (N9), PRONTO_PARA_ENVIO há mais de 2 dias, ENVIADO sem ENTREGUE há mais de 15 dias (`ordering`);
  - curadoria pendente há mais de 3 dias (`curation`);
  - e-mails com falha ou bounce nas últimas 24 h (`notification`, depois da OB7).
- **Alertas do worker**: um job a cada 5 min confere os limiares da tabela de [Alertas](#8-alertas) e, quando um cruza, escreve `log.warn` com `alert: "<código>"` e manda uma mensagem ao Sentry (agrupada pelo código, para não repetir). O Better Stack e o Sentry roteiam para o e-mail e o Discord (O3).
- Testes: unidade das regras de limiar (funções puras); integração das contagens de cada módulo; autorização da rota (CLIENTE e ARTISTA recebem 403, OPERADOR_PRODUCAO lê); axe na tela; medição de desempenho conforme a rotina.

### OB6. Web Vitals de campo

**Por quê:** P1 visto pelo cliente. A rotina de desempenho mede o laboratório; o campo mostra o celular real.

- `useReportWebVitals` num componente cliente pequeno, só na loja, que envia LCP, CLS, INP, FCP e TTFB por `navigator.sendBeacon` para `/api/vitals`, com **amostragem de 25%**.
- A rota valida com Zod, aplica `rateLimit` por IP, registra a **rota modelo** (`/adesivos/[slug]`, nunca a URL com query) e o tipo de conexão, sem IP e sem cookie, e escreve uma linha de log `web vital`. As agregações (p75 por rota e por dia) ficam no fornecedor de logs.
- Mesma origem: a CSP não muda. Conferir que o Lighthouse e o LCP da vitrine não pioram.
- Testes: unidade da validação e da amostragem; E2E conferindo que a rota aceita o formato e recusa lixo.

### OB7. Integrações: e-mail entregue e chamadas externas

**Por quê:** P5 e P9. As falhas de terceiros são as mais prováveis e as mais silenciosas.

- **Resend**: rota `/api/webhooks/mail` (assinatura verificada, idempotente pelo id do evento) para `email.delivered`, `email.bounced` e `email.complained`. O `notification` grava o resultado por envio (sem o endereço) e a `/adm/saude` mostra as falhas. Um bounce em e-mail de pedido aparece no `/adm/pedidos/[id]`, para a equipe contatar o cliente por outro meio.
- **Chamadas externas**: um embrulho comum para o `fetch` dos adapters (Mercado Pago, Melhor Envio, R2, Resend) que loga `integration`, `operation`, `status` e `ms`, sem corpo e sem header de autorização. Ele alimenta os alertas "integração falhando" e "integração lenta".
- **Mercado Pago**: conferir no painel, uma vez por mês, a qualidade da integração (mínimo 73) e o histórico de entregas do webhook; registrar a rotina no `docs/operacao.md`.
- **Melhor Envio**: alerta específico para 401/403 (token vencido ou revogado), que bloqueia frete e etiqueta.
- **Checagem sintética**: workflow agendado (a cada 30 min) que faz só leituras em produção (`/`, uma página de produto, `/sitemap.xml`, `/feed/google.xml`) e falha se algo não responder ou vier vazio. Nada de criar conta, carrinho ou pedido em produção.
- Testes: contrato do webhook do Resend com payloads gravados; unidade do embrulho de `fetch` (não vaza header nem corpo).

## 8. Alertas

Cada alerta tem um roteiro em `docs/operacao.md` (a criar na OB1 e completar a cada etapa): o que significa, como confirmar, o que fazer e quando escalar.

| Código              | Condição                                                              | Fonte           | Gravidade | Etapa    |
| ------------------- | --------------------------------------------------------------------- | --------------- | --------- | -------- |
| `loja-fora`         | `/` ou `/adesivos` falham 2 vezes seguidas                            | Uptime          | Crítico   | OB1      |
| `worker-fora`       | `/health` falha 2 vezes ou check-in do Sentry perdido                 | Uptime / Sentry | Crítico   | OB1, OB2 |
| `banco-fora`        | `/sitemap.xml` sem as páginas ou `/health` 503 pelo banco             | Uptime          | Crítico   | OB1      |
| `dead-letter`       | Algum evento na dead letter                                           | Worker          | Alto      | OB5      |
| `fila-atrasada`     | Evento pendente mais antigo há mais de 5 min                          | Worker          | Alto      | OB5      |
| `pix-sem-confirmar` | Pagamento aprovado no MP há mais de 10 min com pedido sem PAGO        | Worker          | Crítico   | OB5      |
| `webhook-recusado`  | 5 ou mais webhooks com assinatura inválida em 15 min                  | Logs            | Alto      | OB4      |
| `cartao-recusando`  | Taxa de aprovação do cartão < 50% com ≥ 10 tentativas em 1 h          | Worker          | Médio     | OB5      |
| `pedido-parado`     | Pedido além do prazo em qualquer etapa (ver OB5)                      | Worker          | Médio     | OB5      |
| `erro-novo`         | Issue nova ou regressão no Sentry em produção                         | Sentry          | Médio     | OB2      |
| `integracao-falha`  | Mais de 20% de erro numa integração em 15 min, ou 401 do Melhor Envio | Logs            | Alto      | OB7      |
| `email-bounce`      | Bounce ou reclamação de spam                                          | Resend          | Médio     | OB7      |
| `consulta-lenta`    | Mais de 10 consultas acima de 500 ms em 15 min                        | Logs            | Baixo     | OB4      |

Crítico e Alto vão para o e-mail e para o Discord; Médio e Baixo vão só para o e-mail e entram num resumo diário (O3).

## 9. Privacidade e LGPD

- **Nada de dado pessoal na telemetria**: e-mail, nome, CPF/CNPJ, celular, endereço, chave Pix e IP não vão para logs, Sentry nem métricas. Os ids (UUID do usuário, número do pedido) bastam para investigar no `/adm`. A redação do pino continua sendo a rede de proteção, não a regra principal: o campo sensível não deve nem ser passado ao log.
- **Sentry**: `sendDefaultPii: false`, "Prevent Storing of IP Addresses" ligado no projeto e o _data scrubber_ do servidor ativo.
- **Retenção**: logs por 30 dias, erros pelo padrão do Sentry. A exclusão de conta (anonimização) não precisa apagar telemetria, porque ela não guarda o dado pessoal.
- **Operadores**: Sentry e Better Stack tratam dados fora do Brasil. Eles entram na política de privacidade (`/politicas/privacidade`) como operadores, com a data de atualização, na etapa que os ativar.
- **Web Vitals**: sem cookie e sem identificador, então não pedem consentimento (a política de cookies não muda).

## 10. Custos

Meta: **R$ 0 por mês** nos planos gratuitos, com as cotas conferidas antes de ativar cada etapa.

| Serviço            | Uso                               | Cuidado com a cota                                                       |
| ------------------ | --------------------------------- | ------------------------------------------------------------------------ |
| Sentry (Developer) | Erros, crons, alertas             | Limite de eventos por mês: filtrar ruído (bots, extensões do navegador)  |
| Better Stack       | Logs dos dois serviços, monitores | Volume de ingestão e retenção: `info` em produção, Web Vitals a 25%      |
| Render (Free)      | Log stream                        | Já usado; a hibernação continua contornada pelo keepalive ou pelo uptime |
| GitHub Actions     | Keepalive e checagem sintética    | Minutos do plano; os jobs são curtos (`curl`)                            |

Se uma cota estourar, a ordem de corte é: amostragem das Web Vitals, nível de log das consultas lentas e, por último, a retenção.

## 11. Definição de Pronto da fase

- As perguntas P1 a P9 têm resposta sem acesso a servidor, em até 5 minutos, por quem está de plantão.
- Todos os alertas da [tabela](#8-alertas) estão ativos, testados uma vez de propósito (num serviço de teste ou com o limiar rebaixado) e com roteiro em `docs/operacao.md`.
- SLOs medidos por 30 dias e revisados neste documento.
- Seção Observabilidade do `AGENTS.md`, `.env.example` e `src/shared/env-check.ts` atualizados com as variáveis novas (`METRICS_TOKEN`, `SENTRY_AUTH_TOKEN` do build, `LOG_INGEST_URL`, `LOG_INGEST_TOKEN`).
- Política de privacidade atualizada com os operadores.
- Lighthouse da vitrine e de `/adesivos` continua ≥ 90, e as Web Vitals de laboratório não pioram.
