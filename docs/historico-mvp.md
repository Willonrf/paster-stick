# Histórico do MVP

> Registro das etapas 1 a 14 (como foram construídas e o que ficou para depois). O estado atual e as próximas tarefas ficam no [`AGENTS.md`](../AGENTS.md); o MVP está no ar desde o go-live (etapa 9).

## Etapas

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

- Deploy com worker persistente, credenciais de produção do Mercado Pago e webhook configurado: passo a passo em [`docs/go-live.md`](go-live.md), com `npm run env:check -- web|worker` para conferir as variáveis (`src/shared/env-check.ts`: obrigatórias por serviço, formato e atalhos de teste proibidos).
- Conferir os critérios abaixo em produção.

### Critérios de pronto do MVP

- Compra real em produção com Pix.
- Pedido percorre todo o ciclo até ENVIADO, com notificação a cada etapa.
- Artista envia arte e a vê publicada.
- Cobertura ≥ 85% e E2E dos três fluxos verdes no CI.
- Lighthouse ≥ 90 em performance e acessibilidade na vitrine.

### Próximas tarefas

Etapas depois do MVP, na ordem sugerida. Cada uma segue a [Definição de Pronto](../AGENTS.md#definição-de-pronto) e se apoia nas decisões D1 a D6 de [Decisões tomadas](../AGENTS.md#decisões-tomadas).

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

Feito: rotas curtas na raiz com 301 das antigas (D3), home como vitrine e `/manifesto` (D4), sitemap, robots, canonical, Open Graph, JSON-LD, páginas de categoria e de material, `/ajuda` (guia de aplicação e perguntas frequentes com `FAQPage`), `alt` com o artista na página do produto e feed do Google Merchant em `/feed/google.xml`; regras em [SEO](regras/loja-ux-e-seo.md#seo). Falta só configuração, no go-live: verificar o domínio no Google Search Console e enviar o `sitemap.xml`; criar a conta no Merchant Center com o feed, o frete (PAC/SEDEX) e a política de devolução de 7 dias.

#### 11. Navegação da loja em painéis laterais (concluída em 09/12/2026)

Feito: cabeçalho com busca e ícones, menu e conta em painéis laterais, mini-carrinho, barra de categorias, checkout com cabeçalho reduzido, chips de filtros, barra fixa de compra no celular, menu da conta e barra lateral no `/adm` e na `/creatorzone`; regras em [UX](regras/loja-ux-e-seo.md#ux). Depois (15/12/2026): na página do produto, a imagem amplia num `<dialog>` (`ProductZoom`: clique aproxima 2,5× no ponto, o ponteiro move; sem JavaScript, o link abre a imagem) e "Compare o tamanho" desenha os tamanhos à venda, no formato e com a arte, ao lado de um cartão de crédito na mesma escala (`SizeCompare`). No celular, os filtros da listagem abrem num painel à esquerda (`<Drawer>`); sem JavaScript, o link leva ao formulário da página (`#filtros`, mostrado por `:target`).

#### 12. Teste do equipamento (spike, antes de codar 13 e 14)

Equipamento: **Epson EcoTank L3250** (jato de tinta, **só até A4**, sem impressão sem margem em A4), **laminadora BOPP Importway IW003/IW004** (boca de 350 mm, A3 a A6) e **Brother ScanNCut SDX125** (base de 12 × 12″, 305 × 305 mm, que comporta a A4; lê marcas de registro com o scanner próprio no "Imprimir e cortar" do CanvasWorkspace; arquivo nativo `.fcm`, importa SVG pelo CanvasWorkspace).

Medir e registrar: margem real de impressão da L3250 em cada mídia (vinil fosco, brilho, holográfico); se a ScanNCut lê as marcas **depois** da laminação BOPP (o brilho pode refletir no scanner; senão, laminar só a área das peças ou deixar as marcas fora da película); desvio do corte (define a sangria, hoje 2 mm, e a margem de segurança interna); configuração da impressora por mídia (tipo de papel e qualidade) e da ScanNCut (lâmina, pressão, velocidade); se a escala sai exata imprimindo PDF pelo navegador em "Tamanho real". **Kit pronto** em `/adm/producao/calibracao` (equipe de produção): folha A4 em tamanho real (molduras a 3, 5 e 8 mm da borda para a margem real, réguas de 100 mm para a escala, marcas de registro nos cantos, amostras quadrada, retrato e redonda de 5 e 8 cm com sangria de 2 mm) e o arquivo de corte em SVG com a mesma origem (`production/domain/calibration.ts`), mais o roteiro do teste. Falta só a execução física e o registro dos números aqui (as margens medidas vão direto para `/adm/producao/folha`, sem código); até lá vale a folha atual (D7), e nenhuma etapa espera por isso. **Corrige a regra de folhas** em [Curadoria](regras/artistas.md#curadoria-de-artes): a A3 sai (a impressora não imprime A3) e o aproveitamento passa a ser calculado pelo montador do lote.

#### 13. Editor de enquadramento e arquivos da arte (concluída em 09/12/2026)

Feito: enquadramento guardado no envio e conferido por `framingProblem`; editor em canvas na `/creatorzone` e no produto da casa no `/adm/catalogo` (arrastar, zoom, pinça, girar, guias, dpi, prévia por material e, no contorno, a linha de corte com a borda branca); derivados no worker com `sharp` (arquivo de impressão em 300 dpi e vitrine com a marca d'água D5, imagem padrão do produto, script `curation:derivados` para as artes antigas); corte em contorno (D1) com o arquivo de corte em SVG. Regras em [Curadoria](regras/artistas.md#curadoria-de-artes).

A margem de segurança (`SAFETY_MM`, 3 mm) e a sangria (2 mm) ficam como estão (D7) até a medição da etapa 12.

#### 14. Lotes de impressão (concluída em 09/12/2026)

Feito: checklist das impressões pendentes, prévia das folhas A4 com o aproveitamento e as sugestões para a última folha, montagem com o menor desperdício (MaxRects com rotação, testes de propriedade), PDF de impressão em tamanho real com marcas de registro, cabeçalho e régua, arquivo de corte SVG por folha, impressão num clique pelo iframe, ficha e mapa do lote, estados do lote movendo os itens e os eventos do pedido; regras em [Produção](regras/producao-e-expedicao.md#produção). Sem diálogo de impressão, só configurando o Chrome do computador da produção com `--kiosk-printing` (configuração, não código).

Depois (15/12/2026): encaixe do contorno pela forma do corte (regras em [Produção](regras/producao-e-expedicao.md#produção)).

Ficou para depois: confirmar na impressora as marcas de registro no padrão da ScanNCut e a configuração por mídia (`MEDIA_SETTINGS`, "a confirmar"), etapa 12; arte em PDF no lote (hoje imprime à parte: o `sharp` do worker não lê PDF, e rasterizar pediria uma dependência nova, como o pdfium).

### Pós-MVP (não implementar sem decisão)

Split automático de repasse, NF-e automática, brindes por faixa, combos, avaliações, WhatsApp/push, rastreio por webhook da transportadora, personalizados com arte do cliente, extração do primeiro módulo como serviço com troca do outbox por broker.
