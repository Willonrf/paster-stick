# Plano de evolução pós-MVP

> Documento vivo. Versão 0.1 (15/12/2026). O MVP está no ar em https://pasterstick.com.br (Vercel Hobby, worker no Render Free, Supabase, R2). Este plano junta o que vem depois: **segurança primeiro**, depois a observabilidade, o que falta de e-commerce para o cliente, a usabilidade medida e a resiliência da arquitetura, em sprints ordenadas. As regras que guiam o código ficam no `AGENTS.md`, que prevalece em caso de conflito.
>
> Detalhe das trilhas: observabilidade em [`docs/plano-observabilidade.md`](docs/plano-observabilidade.md); plano do MVP (modelo relacional e referências da fase anterior) em [`docs/plano-mvp.md`](docs/plano-mvp.md).

## Sumário

1. [Princípios](#1-princípios)
2. [Diagnóstico do estado atual](#2-diagnóstico-do-estado-atual)
3. [Comparação com o mercado](#3-comparação-com-o-mercado)
4. [Decisões](#4-decisões)
5. [Sprints](#5-sprints)
6. [Trilha S: segurança](#6-trilha-s-segurança)
7. [Trilha OB: observabilidade](#7-trilha-ob-observabilidade)
8. [Trilha L: loja e relacionamento com o cliente](#8-trilha-l-loja-e-relacionamento-com-o-cliente)
9. [Trilha U: usabilidade medida](#9-trilha-u-usabilidade-medida)
10. [Trilha A: arquitetura, resiliência e escala](#10-trilha-a-arquitetura-resiliência-e-escala)
11. [O que não fazer agora](#11-o-que-não-fazer-agora)
12. [Referências](#12-referências)

---

## 1. Princípios

- **Segurança antes de funcionalidade.** É um e-commerce: guarda CPF, endereço e pedidos, e movimenta dinheiro (Pix, cartão, repasse a artistas). Nenhuma funcionalidade nova passa na frente de uma falha de segurança conhecida.
- **Medir antes de otimizar.** Mudança de UX e de conversão só depois de existir a medida (funil, Web Vitals de campo, teste com usuários). Sem dado, a mudança é opinião.
- **Obrigação legal é requisito, não melhoria.** O Decreto 7.962/2013 e o CDC (atendimento eletrônico, termos do contrato, arrependimento) entram na frente das funcionalidades de conversão.
- **O tamanho certo.** A arquitetura já está acima da média para uma loja deste porte. A próxima camada é aguentar falhas nas bordas e operar bem, não adicionar padrões (ver [O que não fazer agora](#11-o-que-não-fazer-agora)).
- **Toda sprint fecha pela Definição de Pronto do `AGENTS.md`**: testes, CI verde, autorização testada, documento da área atualizado e medição das telas.

## 2. Diagnóstico do estado atual

Verificado em 15/12/2026 no repositório e no GitHub.

### 2.1 Segurança

| #   | Achado                                                                                                                                                                                                                                                             | Risco | Sprint |
| --- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ----- | ------ |
| D1  | O repositório é **público** e está com _secret scanning_, _push protection_ e Dependabot **desligados** (API do GitHub). A busca no histórico por padrões de credencial (Mercado Pago, Resend, chaves privadas, URL do Supabase com senha, `.env`) não achou nada. | Alto  | 1      |
| D2  | As regras diziam "`npm audit` e Dependabot no CI", mas **não há** passo de `npm audit` no `ci.yml` nem `.github/dependabot.yml`. Este é o audit que ficou para trás.                                                                                               | Alto  | 1      |
| D3  | `npm audit`: 6 vulnerabilidades moderadas, **todas em dependências de desenvolvimento** (`testcontainers` → `archiver` → `glob`/`minimatch`); `npm audit --omit=dev` dá 0.                                                                                         | Baixo | 1      |
| D4  | Não há análise estática de segurança (CodeQL é gratuito em repositório público) nem `SECURITY.md` com o canal para relatar vulnerabilidade.                                                                                                                        | Médio | 1      |
| D5  | O `/metrics` do worker é público (volume da fila e da dead letter).                                                                                                                                                                                                | Baixo | 2      |
| D6  | **O cadastro não verifica o e-mail.** É possível criar conta com o e-mail de outra pessoa, e ela passa a receber os e-mails transacionais.                                                                                                                         | Médio | 2      |
| D7  | **Não existe "esqueci a senha".** O cliente tem o link mágico, mas a equipe não tem (2FA), então uma senha perdida só se resolve com outro ADMIN ou no banco.                                                                                                      | Médio | 2      |
| D8  | A CSP libera script inline (aceito e documentado, por causa das páginas estáticas do Next.js). Avaliar o _nonce_ nas páginas dinâmicas sensíveis (checkout, conta, `/adm`) sem custar a vitrine estática.                                                          | Médio | 2      |
| D9  | Não há backup próprio do banco nem restauração testada. Pedidos, extrato e NF-e são obrigação fiscal.                                                                                                                                                              | Alto  | 2      |
| D10 | Não há modelo de ameaças escrito nem revisão sistemática contra um padrão (OWASP ASVS). O ZAP do CI é só a varredura passiva (baseline).                                                                                                                           | Médio | 2      |
| D11 | Não há roteiro de rotação de segredos (`DATA_ENCRYPTION_KEY` não pode ser trocada sem recifrar; as outras podem).                                                                                                                                                  | Médio | 2      |

### 2.2 Loja e cliente

| #   | Achado                                                                                                                                                                                                                              | Sprint |
| --- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------ |
| D12 | **Não há avaliação de produto** nem comentário de cliente. A vitrine não tem prova social além dos selos calculados.                                                                                                                | 6      |
| D13 | **O atendimento é só um `mailto:` no rodapé**: sem formulário, protocolo, prazo nem registro. O Decreto 7.962/2013 (art. 4º, V e parágrafo único) exige atendimento eletrônico eficaz e resposta em até 5 dias.                     | 4      |
| D14 | `/conta/dados` e `/conta/enderecos` aparecem nas regras, mas **não existem**: o cliente não edita nome e e-mail nem guarda endereços (o checkout repete tudo a cada compra, menos o CPF e o celular).                               | 4      |
| D15 | Não há página de **termos de uso e condições de venda**. Há trocas, privacidade e cookies, mas o decreto pede o contrato acessível antes da compra.                                                                                 | 4      |
| D16 | Falta o que os grandes players já ensinaram ao cliente a esperar: perguntas e respostas no produto, favoritos, "comprar de novo", rastreio com link direto.                                                                         | 7      |
| D17 | Não há **funil medido** (produto visto → carrinho → checkout → pago). Sem ele, não dá para saber onde o cliente desiste nem se uma mudança ajudou.                                                                                  | 5      |
| D18 | A usabilidade só foi verificada por máquina (axe e Lighthouse). O axe acha cerca de metade dos problemas de acessibilidade (Deque, 2021). Não há teste com pessoas nem nota SUS. Falta o link "pular para o conteúdo" (WCAG 2.4.1). | 8      |

### 2.3 Arquitetura e operação

| #   | Achado                                                                                                                              | Sprint |
| --- | ----------------------------------------------------------------------------------------------------------------------------------- | ------ |
| D19 | O pagamento depende de o webhook chegar; não há conciliação ativa com o Mercado Pago. O mesmo vale para a etiqueta do Melhor Envio. | 9      |
| D20 | Não há timeout padrão nas chamadas externas: um Mercado Pago lento prende a Server Action até o limite da função.                   | 9      |
| D21 | `outbox_events` e `processed_events` só crescem.                                                                                    | 9      |
| D22 | A vitrine e o produto vão ao banco a cada visita (sem cache de dados).                                                              | 10     |
| D23 | Não há ambiente de teste com banco próprio: migração, alerta e integração são testados no CI ou em produção.                        | 9      |
| D24 | **Os termos da Vercel restringem o Hobby a uso pessoal e não comercial** (a confirmar no texto vigente). A loja vende. Ver V1.      | —      |
| D25 | O worker no Render Free é ponto único de falha (hiberna; o keepalive contorna). O outbox segura os eventos enquanto ele está fora.  | —      |

O que já está forte e não precisa de nova sprint: autorização em três camadas, IDOR testado, 2FA e sessão curta da equipe, login recente, bloqueio progressivo, dados sensíveis cifrados, auditoria imutável, cartão fora do servidor, webhook assinado e idempotente, outbox com dead letter e testes de propriedade nos módulos de dinheiro.

## 3. Comparação com o mercado

Referências escolhidas pelo modelo de negócio: **Etsy** (marketplace de artistas independentes), **Redbubble/Society6** (arte de artista impressa sob demanda, o caso mais parecido) e, pelo hábito do cliente brasileiro, **Mercado Livre, Amazon, Shopee e Magalu**.

| Funcionalidade                       | Etsy                 | Redbubble | ML / Amazon / Shopee  | Paster Stick hoje            | Plano         |
| ------------------------------------ | -------------------- | --------- | --------------------- | ---------------------------- | ------------- |
| Avaliação com nota, texto e foto     | Sim                  | Sim       | Sim                   | Não                          | L3, sprint 6  |
| "Compra verificada" na avaliação     | Sim                  | Sim       | Sim                   | Não                          | L3            |
| Resposta da loja/artista à avaliação | Sim                  | —         | Sim                   | Não                          | L3            |
| Perguntas e respostas no produto     | Mensagem ao vendedor | —         | Sim (ML: "Perguntas") | Não                          | L4, sprint 7  |
| Canal de atendimento com protocolo   | Sim                  | Sim       | Sim                   | Só e-mail no rodapé          | L1, sprint 4  |
| Favoritos / lista de desejos         | Sim                  | Sim       | Sim                   | Não                          | L5, sprint 7  |
| Comprar de novo                      | Sim                  | —         | Sim                   | Não                          | L5            |
| Endereços salvos                     | Sim                  | Sim       | Sim                   | Não                          | L2, sprint 4  |
| Rastreio na página do pedido         | Sim                  | Sim       | Sim                   | Código de rastreio, sem link | L5            |
| Página do artista com história       | Sim                  | Sim       | —                     | **Sim**                      | —             |
| Selo de autoria humana               | —                    | —         | —                     | **Sim** (diferencial)        | —             |
| Pix com QR Code                      | —                    | —         | Sim                   | **Sim**                      | —             |
| Reputação externa (Reclame Aqui)     | —                    | —         | Sim                   | Não                          | L6, sprint 10 |

O diferencial da Paster Stick (arte humana declarada, artista como protagonista, produção sob demanda) já está no ar. O que falta é a camada de **confiança e relacionamento** que o cliente espera de qualquer loja: ver o que outros compradores acharam, falar com a loja com facilidade e voltar a comprar sem refazer tudo.

A pesquisa sustenta a prioridade das avaliações: o volume de avaliações afeta as vendas (Chevalier e Mayzlin, 2006); mostrar avaliações aumenta a conversão, com o maior ganho nas primeiras (Askalidis e Malthouse, 2016; Spiegel Research Center, 2017); e a utilidade percebida depende do texto e da profundidade, não só da nota (Mudambi e Schuff, 2010). A confiança é o que antecede a intenção de compra na loja on-line (Gefen, Karahanna e Straub, 2003; McKnight, Choudhury e Kacmar, 2002). Atendimento visível, política clara e prova social são sinais de confiança.

## 4. Decisões

### Tomadas

| #         | Decisão                                                                                                                                                                                            |
| --------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| O1–O3, O6 | Observabilidade: Vercel Hobby **por enquanto**, Better Stack para logs e uptime, alertas por e-mail e Discord, domínio `pasterstick.com.br` ([detalhe](docs/plano-observabilidade.md#4-decisões)). |
| P1        | **Ordem**: segurança (sprints 1 e 2) antes de qualquer funcionalidade nova; observabilidade básica logo depois, para detectar abuso e falha.                                                       |
| L-c       | Anti-spam do formulário de contato: **campo-armadilha + rate limit + sessão**; captcha (Cloudflare Turnstile) só se o spam aparecer (decidido em 19/12/2026).                                      |

### Em aberto

| #   | Decisão                                     | Recomendação                                                                                                                                                                                                               | Quando            |
| --- | ------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------- |
| V1  | Vercel Pro (cerca de US$ 20/mês)            | Validar nos custos da operação (responsável: dono do projeto). Se os termos vigentes confirmarem a restrição comercial do Hobby, migrar. O Pro também traz o log drain (simplifica a OB4). Até a validação, segue o Hobby. | Antes da sprint 5 |
| V2  | Worker pago no Render (cerca de US$ 7/mês)  | Quando as vendas justificarem: sem hibernação, sem keepalive.                                                                                                                                                              | Sprint 10         |
| L-a | Moderação das avaliações                    | **Prévia**: a avaliação só aparece depois de aprovada pela equipe (volume baixo, risco de conteúdo ofensivo e de golpe nos comentários).                                                                                   | Sprint 6          |
| L-b | Foto na avaliação                           | **Sim, opcional**, pelo mesmo upload assinado do R2 e com moderação. Foto do adesivo aplicado é a prova social mais forte para adesivo.                                                                                    | Sprint 6          |
| L-d | Pedido de avaliação por e-mail              | **Um e-mail, 10 dias depois de ENTREGUE**, com descadastro em um clique. É relacionado à compra, mas a LGPD pede base legal (legítimo interesse) e opção de saída; registrar na política de privacidade.                   | Sprint 6          |
| L-e | Marketing (newsletter, carrinho abandonado) | **Fora** até haver decisão sobre consentimento (o MVP não tem marketing e a política de privacidade diz isso).                                                                                                             | —                 |

## 5. Sprints

Sprints de duas semanas, na ordem de execução. Cada uma é um ou poucos PRs. A coluna "Trilhas" aponta o detalhe.

| Sprint | Tema                                             | Entregas principais                                                                                                                                                                                                                                                                                                                               | Trilhas         |
| ------ | ------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------- |
| **1**  | Segurança da cadeia: o audit que ficou para trás | Secret scanning e push protection, Dependabot (alertas, atualizações e `dependabot.yml`), `npm audit` no CI, CodeQL, `SECURITY.md`, as 6 moderadas resolvidas, proteção da `master`                                                                                                                                                               | S1              |
| **2**  | Segurança da aplicação                           | Modelo de ameaças, revisão ASVS nível 2 das áreas críticas, verificação de e-mail, "esqueci a senha", `/metrics` com token, backup com restauração testada, roteiro de segredos, avaliação do nonce na CSP                                                                                                                                        | S2, S3          |
| **3**  | Saber quando cai                                 | OB1 (health verdadeiro, uptime, alertas no Discord e no e-mail) e OB2 (Sentry com versão, source maps e crons), `docs/operacao.md`. **Código entregue (16/12/2026)**; Sentry configurado; ficam em aberto o Better Stack, o alerta de check-in do `worker-jobs` e o teste proposital (roteiro em `docs/operacao.md`)                              | OB1, OB2        |
| **4**  | Atendimento e conformidade                       | Central de atendimento com protocolo e prazo de 5 dias (L1), termos de uso (L1), `/conta/dados` e `/conta/enderecos` (L2), link "pular para o conteúdo", arte no cadastro do produto (L7), lacunas AS1 a AS6 do ASVS (senha vazada, troca de senha, aviso de mudança na conta, aparelhos conectados, rate limits, recuperação completa da equipe) | L1, L2, L7, U   |
| **5**  | Ver o que acontece                               | OB3 (logs com correlação) e OB4 (Better Stack), funil de compra sem cookie (U1)                                                                                                                                                                                                                                                                   | OB3, OB4, U1    |
| **6**  | Avaliações de produto                            | Avaliação de compra verificada com nota, texto e foto, moderação, resposta da loja, média na vitrine e no JSON-LD, e-mail de pedido de avaliação                                                                                                                                                                                                  | L3              |
| **7**  | Comentários e recompra                           | Perguntas e respostas no produto (a aba de comentários), favoritos, comprar de novo, rastreio com link                                                                                                                                                                                                                                            | L4, L5          |
| **8**  | Usabilidade medida                               | Avaliação heurística, teste com 5 pessoas por perfil, SUS, revisão WCAG manual (teclado e leitor de tela), correções                                                                                                                                                                                                                              | U2, U3          |
| **9**  | Resiliência                                      | Conciliação de pagamentos e etiquetas, timeouts e novas tentativas, retenção do outbox, ambiente de teste com banco próprio                                                                                                                                                                                                                       | A1–A4           |
| **10** | Escala e saúde do negócio                        | Cache da vitrine, OB5 (`/adm/saude`), OB6 (Web Vitals de campo), OB7 (e-mail entregue), reputação externa, worker pago se V2                                                                                                                                                                                                                      | A5, OB5–OB7, L6 |

Pendências do MVP que correm em paralelo, sem sprint (configuração ou trabalho físico): teste do equipamento (etapa 12), Google Search Console e Merchant Center, e conferência dos critérios de pronto do MVP em produção.

## 6. Trilha S: segurança

### S1. Cadeia de suprimentos e repositório (sprint 1)

**Entregue em 15/12/2026.** As 6 moderadas saíram com o `testcontainers` 12.2.3 (que não usa mais o `archiver`); sem e-mail público da empresa, o `SECURITY.md` aponta para o relato privado do GitHub.

- **GitHub** (configuração): ligar _secret scanning_, _push protection_, Dependabot alerts e Dependabot security updates; proteger a `master` (PR obrigatório, CI verde obrigatório, sem _force push_); conferir as permissões dos workflows (`permissions:` mínimas em cada job).
- **`.github/dependabot.yml`**: npm semanal (agrupando as atualizações de desenvolvimento) e `github-actions` mensal.
- **`npm audit` no CI**: `npm audit --omit=dev --audit-level=high` **bloqueia** o PR (dependência de produção); o relatório completo, com as de desenvolvimento, sai como aviso.
- **Resolver as 6 moderadas** (D3): `npm audit fix` ou atualizar o `testcontainers`; conferir que a integração continua verde.
- **CodeQL** (JavaScript/TypeScript) em PR e semanal, com as consultas `security-extended`; alerta alto bloqueia.
- **`SECURITY.md`**: como relatar uma vulnerabilidade (e-mail da empresa), prazo de resposta e escopo.
- Corrigir a afirmação errada em `docs/regras/identidade-e-seguranca.md` (D2).

Pronto quando: um segredo de teste num commit é barrado pelo _push protection_; um PR com dependência vulnerável de produção fica vermelho; o CodeQL roda e não tem alerta alto aberto.

### S2. Revisão da aplicação (sprint 2)

**Entregue (16/12/2026).** `/metrics` com token, inventário das Server Actions (teste que reprova action sem sessão), verificação de e-mail, "esqueci a senha", modelo de ameaças ([`docs/seguranca/ameacas.md`](docs/seguranca/ameacas.md)), revisão ASVS ([`docs/seguranca/asvs.md`](docs/seguranca/asvs.md), lacunas AS1 a AS6 para a sprint 4, sem issue pública porque o repositório é aberto), CSP com nonce nas páginas sensíveis ([`docs/seguranca/csp.md`](docs/seguranca/csp.md)), ZAP ativo mensal contra o build efêmero e `identity:reset-2fa`. A revisão achou três ações sensíveis sem login recente (troca da chave Pix pelo artista, comissão e exclusão da conta), corrigidas. A revisão achou que o rate limit do Better Auth não cobria as Server Actions de autenticação (só `/api/auth/*`); elas ganharam limite próprio. Ajuste do plano: a redefinição da equipe não pede o código do 2FA na tela; o código continua exigido no login seguinte, e equipe sem 2FA nem recebe o link.

- **Modelo de ameaças** (STRIDE, Shostack, 2014) dos quatro fluxos que movimentam dinheiro ou dado pessoal: checkout e pagamento, webhook, upload de arte e `/adm` (incluindo repasse). Registrar em `docs/seguranca/ameacas.md`: ativos, fronteiras de confiança, ameaças, mitigação existente e lacunas.
- **Revisão pelo OWASP ASVS 5.0, nível 2**, nos capítulos de autenticação, sessão, controle de acesso, validação, arquivos e API. Cada item que falta vira issue.
- **Inventário de Server Actions**: um script lista toda `"use server"` e confere que cada uma chama `auth()`/`authorize` e tem teste de autorização. Entra no CI para não regredir.
- **Verificação de e-mail** no cadastro (Better Auth): a conta funciona para comprar, mas o e-mail só é tido como confirmado depois do link. Trocar o e-mail (L2) exige confirmar o novo.
- **"Esqueci a senha"**: para o cliente, pelo Better Auth, com token de uso único e curto e sem revelar se o e-mail existe. Para a equipe: a redefinição exige o código do 2FA e derruba as sessões abertas; procedimento de recuperação documentado (2FA perdido = outro ADMIN pelo `identity:grant`, auditado).
- **`/metrics` com token** (já previsto na OB1, adiantado aqui).
- **CSP**: medir o custo do _nonce_ nas páginas já dinâmicas (checkout, conta, `/adm`) e decidir; a vitrine estática continua como está.
- **ZAP ativo** (_full scan_) contra um ambiente de teste, **nunca contra a produção**, uma vez por sprint de segurança.

### S3. Dados e segredos (sprint 2)

**Entregue em parte (16/12/2026)**: roteiro de segredos, troca sem queda da `DATA_ENCRYPTION_KEY` (chave anterior só para decifrar + `npm run crypto:reencrypt`) e do `BETTER_AUTH_SECRET` (`BETTER_AUTH_SECRETS`, com o 2FA preservado), e retenção aplicada por job do worker, tudo em [`docs/operacao.md`](docs/operacao.md). A retenção corrigiu o plano: as sessões (registro de acesso com IP) ficam 6 meses pelo Marco Civil (art. 15), não 30 dias; e o carrinho anônimo, prometido em 60 dias, nunca era apagado do banco. **Backup e restauração ficaram para uma sprint futura** (decisão de 16/12/2026). Lacuna nova: não há como recuperar a conta da equipe que perdeu o autenticador e os códigos de recuperação; um script `identity:reset-2fa`, auditado e executado por outro ADMIN, entra na parte 4.

- **Backup próprio**: `pg_dump` diário por workflow agendado, cifrado (chave fora do repositório), guardado no R2 num bucket separado com retenção de 30 dias. Conferir antes o que o plano do Supabase já guarda.
- **Restauração testada** a cada trimestre num banco descartável, com o tempo medido; roteiro em `docs/operacao.md`.
- **Roteiro de rotação de segredos**: o que cada um protege, onde fica (Vercel, Render, GitHub) e como trocar sem queda. `DATA_ENCRYPTION_KEY` precisa de um script de recifragem antes de poder ser trocada (hoje não há).
- **Retenção de dados pessoais**: confirmar os prazos (pedido e NF-e por obrigação fiscal; carrinho anônimo 60 dias; logs 30 dias) e registrar na política de privacidade.

## 7. Trilha OB: observabilidade

Detalhe completo em [`docs/plano-observabilidade.md`](docs/plano-observabilidade.md). Resumo e encaixe nas sprints:

| Etapa | Sprint | Entrega                                                                        |
| ----- | ------ | ------------------------------------------------------------------------------ |
| OB1   | 3      | `/health` verdadeiro, `/metrics` com token (adiantado na S2), uptime e alertas |
| OB2   | 3      | Sentry com versão, source maps, contexto sem dado pessoal e crons              |
| OB3   | 5      | Logs com id de requisição, correlação pela fila e linhas de negócio (entregue) |
| OB4   | 5      | Logs no Better Stack por 30 dias (stream do Render; envio próprio do site)     |
| OB5   | 10     | `/adm/saude` e alertas de negócio (Pix sem confirmar, pedido parado)           |
| OB6   | 10     | Web Vitals de campo                                                            |
| OB7   | 10     | E-mail entregue (webhook do Resend) e chamadas externas                        |

## 8. Trilha L: loja e relacionamento com o cliente

### L1. Atendimento e conformidade (sprint 4)

**Entregue (19/12/2026)**: termos de uso em `/politicas/termos` e a central de atendimento (módulo `support`, regras em [`docs/regras/atendimento.md`](docs/regras/atendimento.md)), com o anti-spam da L-c.

- **Central de atendimento** (`/ajuda/contato`, ligada no rodapé, na página do pedido e na `/ajuda`): formulário com assunto (dúvida, pedido, troca ou defeito, **arrependimento em 7 dias**, artista, outro), pedido opcional (o cliente logado escolhe entre os próprios pedidos) e mensagem. Gera um **protocolo** (`#A1001`) mostrado na tela e enviado por e-mail.
- **Módulo `support`** (novo): tabela `support_tickets` e `support_messages`, status `ABERTO → EM_ATENDIMENTO → RESPONDIDO → ENCERRADO`, eventos `atendimento.aberto` e `atendimento.respondido` (o e-mail ao cliente sai pelo `notification`, como manda a regra).
- **`/adm/atendimento`** (ADMIN e OPERADOR_PRODUCAO): fila por prazo, resposta pela tela (vai por e-mail com o protocolo), notas internas e ligação com o pedido. Alerta quando um chamado chega a 4 dias sem resposta (o decreto dá 5).
- Visitante sem conta também abre chamado (com e-mail). Anti-spam pela decisão L-c. O e-mail do visitante fica no chamado e sai na anonimização.
- **Arrependimento**: o assunto "arrependimento" num pedido ENTREGUE há até 7 dias abre o fluxo de devolução, com a orientação na tela; o reembolso continua pela equipe.
- **Termos de uso e condições de venda** em `/politicas/termos`: contrato acessível antes da compra (o checkout liga para ele), com a data de atualização e no sitemap.
- Testes: domínio do status e do prazo, autorização (o cliente só vê os próprios chamados), contrato do evento, E2E de abrir e responder, axe.

### L2. Conta completa (sprint 4)

**Entregue (19/12/2026)**; o aviso no e-mail antigo saiu com os eventos da AS3.

- `/conta/dados`: nome; troca de e-mail com confirmação no endereço novo e aviso no antigo (exige login recente).
- `/conta/enderecos`: até 5 endereços salvos, um padrão, autopreenchidos no checkout (o snapshot do pedido continua). O endereço salvo é dado pessoal: entra na exportação LGPD e sai na anonimização.
- Corrigir as regras que citavam essas telas como existentes (D14).

### L3. Avaliações de produto (sprint 6)

- **Só quem comprou**: a avaliação nasce de um item de pedido ENTREGUE (uma por item e pedido), com o selo "Compra verificada". Sem compra, sem avaliação, o que evita avaliação falsa e golpe.
- **Conteúdo**: nota de 1 a 5, título opcional, texto (até 2000), até 3 fotos (upload assinado no R2, mesma conferência de tipo pelo conteúdo, imagem reduzida no worker). O nome aparece como "Maria S." e a cidade fica opcional.
- **Moderação prévia** (L-a) em `/adm/avaliacoes`: aprovar, recusar com motivo fixo (ofensivo, dado pessoal, fora do assunto, propaganda, outro) ou pedir edição. A recusa avisa o cliente.
- **Resposta pública** da loja; o artista vê as avaliações dos próprios produtos na `/creatorzone` e pode sugerir a resposta.
- **Exibição**: média e quantidade no card e no produto, distribuição por nota, filtro "com foto", ordenação (mais recentes, mais úteis) e voto de "útil" (um por conta). O JSON-LD do produto ganha `aggregateRating` e `review`, seguindo as regras de _review snippet_ do Google.
- **Pedido de avaliação** por e-mail (L-d), 10 dias depois de ENTREGUE, com link direto e descadastro.
- **LGPD**: a anonimização da conta troca o nome por "Cliente" e mantém o texto (decidir no modelo de ameaças se as fotos saem).
- Testes: domínio (quem pode avaliar, uma por item, média sem `float`), propriedade da média, autorização e IDOR, moderação, JSON-LD, E2E de compra → entrega → avaliação → publicação, axe, medição de desempenho do produto (a avaliação não pode piorar o LCP).

### L4. Perguntas e respostas no produto: a aba de comentários (sprint 7)

- Aba "Perguntas" no produto: o cliente logado pergunta; a equipe (e o artista, nos produtos dele) responde. Só aparece publicada depois de respondida e moderada, para a página não acumular pergunta sem resposta.
- Antes de perguntar, o cliente vê as perguntas existentes e a `/ajuda` (menos pergunta repetida).
- Aviso por e-mail quando a pergunta é respondida (evento `pergunta.respondida`).
- Comentário livre sem compra **não** entra: a avaliação verificada (L3) cumpre a prova social, e a pergunta (L4) cumpre a conversa. Um terceiro canal aberto atrairia spam e exigiria moderação sem retorno.

### L5. Recompra e acompanhamento (sprint 7)

- **Favoritos** (logado; anônimo no cookie, mesclado no login como o carrinho), com a página `/conta/favoritos`.
- **Comprar de novo** no pedido: põe no carrinho os itens que ainda estão à venda, com o preço atual e o aviso do que mudou.
- **Rastreio**: link direto para o rastreio dos Correios na página do pedido e no e-mail de envio.
- Avaliar depois: "Seguir artista" com aviso de arte nova (é comunicação recorrente: exige decisão de consentimento, L-e).

### L6. Reputação externa (sprint 10)

- Perfil verificado no Reclame Aqui, com o selo na página de atendimento. O cliente brasileiro consulta a reputação antes da primeira compra numa loja nova.
- Avaliações da loja no Google (Perfil da Empresa), se fizer sentido para o negócio.

### L7. Arte no cadastro do produto (sprint 4)

**Entregue (16/12/2026)**, com o link "pular para o conteúdo" (U3). A arte é conferida antes de o produto existir; a arte em PDF não gera vitrine, e o produto fica com o selo da inicial.

Pedido do dono do negócio (15/12/2026). Hoje a seção "Arte e arquivo de impressão" (`HouseArtForm`) só aparece na edição (`/adm/catalogo/[id]`): o produto da casa nasce sem arte e precisa de uma segunda visita à tela.

- **"Novo produto"** (`/adm/catalogo/novo`) passa a ter a seção "Arte e arquivo de impressão": a arte é enviada no mesmo cadastro, conferida contra o formato escolhido (N6), e os derivados (arquivo de impressão e vitrine com marca d'água, D5) saem pelo `arte.da_casa_enviada`, como já acontece na edição.
- **Sai o campo "Imagem (opcional)"** (`imageUrl` digitado como URL) da criação e da edição: a vitrine vem sempre dos derivados, da arte da casa ou da arte aprovada na curadoria (que o handler do catálogo já preenche). Sai também o aviso "Adicione a imagem de vitrine" do produto de artista.
- Produto que já tem imagem por URL fica com ela até receber uma arte; publicar passa a exigir a arte com os derivados prontos.
- Atualizar [`docs/regras/catalogo-e-carrinho.md`](docs/regras/catalogo-e-carrinho.md) e os E2E `catalog.spec.ts` e `house-art.spec.ts`.

## 9. Trilha U: usabilidade medida

### U1. Funil de compra (sprint 5)

**Entregue (27/12/2026).** Decisão do dono do negócio (27/12/2026): além da linha de log, cada etapa soma num total por dia no banco (`funnel_daily`, sem dado pessoal), com o quadro no painel do `/adm`. Sem isso, os números se perderiam até a OB4 (na Vercel Hobby o log dura 1 hora). "Pagamento gerado" conta o pedido que chega a AGUARDANDO_PAGAMENTO (uma vez por pedido, mesmo com várias tentativas de cobrança). Regras em [`docs/regras/loja-ux-e-seo.md`](docs/regras/loja-ux-e-seo.md).

- Eventos de servidor, **sem cookie e sem identificador pessoal**: produto visto, item adicionado, checkout aberto, pedido criado, pagamento gerado e pago. Cada um vira uma linha de log (`funil`), agregada no Better Stack por dia, com a taxa de passagem entre as etapas.
- Base para a sprint 8 e para medir cada mudança depois dela. Teste A/B fica fora (precisa de volume que a loja ainda não tem; Kohavi, Tang e Xu, 2020).

### U2. Avaliação heurística e checklist de checkout (sprint 8)

- Duas pessoas avaliam, de forma independente, a loja, o checkout e a conta pelas **10 heurísticas de Nielsen** (1994), com a gravidade de cada problema (0 a 4).
- Checklist das diretrizes de checkout e de página de produto do **Baymard Institute** (o abandono médio de carrinho que ele mede fica perto de 70%; as maiores causas são custo extra inesperado, conta obrigatória e processo longo). O checkout atual já ataca as três (frete cedo, conta dentro do checkout, uma página); a avaliação confirma ou desmente.
- `/adm` e `/creatorzone` entram com as mesmas heurísticas (status visível, prevenção de erro, confirmação nas ações irreversíveis).

### U3. Teste com pessoas e acessibilidade manual (sprint 8)

- **Teste com 5 pessoas por perfil** (Nielsen e Landauer, 1993; Nielsen, 2000): cliente de primeira compra no celular e artista enviando a primeira arte. Tarefas: achar um adesivo pelo tema, calcular o frete, comprar com Pix, abrir um chamado. Medir sucesso, tempo, erros e aplicar o **SUS** (Brooke, 1996): meta ≥ 80, acima da média de 68 (Bangor, Kortum e Miller, 2009).
- **WCAG 2.2 AA manual**: navegação só por teclado em todo o fluxo de compra, leitor de tela (NVDA no desktop, TalkBack no Android), zoom de 200%, foco visível, mensagens de erro anunciadas. O axe continua no CI como piso, não como teto.
- **Link "pular para o conteúdo"** em todos os layouts (D18), adiantado para a sprint 4.
- Cada problema achado vira issue com a gravidade; os de gravidade 3 e 4 entram na própria sprint.
- Repetir U2 e U3 a cada seis meses ou depois de mudança grande de fluxo.

## 10. Trilha A: arquitetura, resiliência e escala

| #   | Sprint | Entrega                                                                                                                                                                                                                                                                                                                          |
| --- | ------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| A1  | 9      | **Conciliação de pagamentos**: job no worker que consulta no Mercado Pago as cobranças PENDENTES há mais de 10 min e aplica o status pelo mesmo caminho do webhook (idempotente por `provider_payment_id`). Webhook perdido é a falha mais comum e mais cara de um e-commerce. O mesmo para a compra de etiqueta parada no meio. |
| A2  | 9      | **Timeout e nova tentativa** num embrulho comum do `fetch` dos adapters: timeout por operação (`AbortSignal.timeout`), nova tentativa com _backoff_ só em operação idempotente (consulta, ou criação com `X-Idempotency-Key`). Junto com a OB7, que mede.                                                                        |
| A3  | 9      | **Retenção**: job que apaga `outbox_events` processados há mais de 30 dias (a dead letter fica) e os `processed_events` correspondentes; índices parciais nos pendentes.                                                                                                                                                         |
| A4  | 9      | **Ambiente de teste**: um preview da Vercel ligado a um banco Supabase separado e a um worker de teste, com Mercado Pago sandbox e Melhor Envio sandbox. Lá rodam o ZAP ativo, os alertas de propósito e as migrações antes da produção.                                                                                         |
| A5  | 10     | **Cache da vitrine** com Cache Components do Next.js 16, invalidado por tag quando um produto é publicado, despublicado ou tem o preço alterado. O carrinho, a conta e o checkout continuam dinâmicos. É a maior alavanca de escala de uma loja: a leitura é a maior parte do tráfego.                                           |
| A6  | 10     | **Worker pago** (V2) quando as vendas justificarem.                                                                                                                                                                                                                                                                              |
| A7  | —      | **Revisão a cada 6 meses** do volume (pedidos/dia, eventos/min, tamanho do banco) contra os limites do Supabase, da Vercel e do Render, registrada aqui.                                                                                                                                                                         |

## 11. O que não fazer agora

Exagero para uma loja deste porte. Cada item volta à mesa só com um número que o justifique (registrado na revisão A7).

| Item                                                                                  | Por que não                                                                                                                                                               |
| ------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Microsserviços, Kafka, RabbitMQ                                                       | O outbox no Postgres aguenta milhares de eventos por minuto, muito acima do volume de uma loja de adesivos. A extração de módulo segue como possibilidade, não como meta. |
| Kubernetes, várias regiões, _service mesh_                                            | Custo e operação sem demanda; a Vercel e o Render já cuidam da infraestrutura.                                                                                            |
| CQRS com banco de leitura separado, _event sourcing_                                  | O extrato que só recebe inserções já dá a auditoria; o cache da vitrine (A5) resolve a leitura.                                                                           |
| Redis                                                                                 | O cache do Next.js e o Postgres cobrem a escala; o Redis seria mais um serviço para pagar e vigiar.                                                                       |
| Tracing distribuído completo (OpenTelemetry com coletor, Prometheus/Grafana próprios) | Sentry e logs correlacionados respondem às perguntas da operação (O5 da observabilidade).                                                                                 |
| Motor de orquestração de saga (Temporal e semelhantes)                                | A coreografia atual dá conta; o risco é complexidade, não volume.                                                                                                         |
| Engenharia de caos, orçamento de erro formal                                          | Limiares simples nos alertas bastam por enquanto.                                                                                                                         |
| Teste A/B                                                                             | Sem volume, o resultado não tem significância; o funil (U1) e o teste com pessoas (U3) dão mais informação.                                                               |
| Mais camadas de DDD (mediador, CQRS interno, repositório para cada consulta)          | A disciplina já existe; 13 módulos já é bastante. O cuidado agora é não fragmentar mais.                                                                                  |
| Chat ao vivo                                                                          | Sem equipe para responder na hora, vira promessa quebrada; a central com protocolo e prazo (L1) é o compromisso que dá para cumprir.                                      |

## 12. Referências

Usabilidade e experiência:

- Bangor, A.; Kortum, P.; Miller, J. (2009). Determining what individual SUS scores mean: adding an adjective rating scale. _Journal of Usability Studies_, 4(3), 114–123.
- Baymard Institute. _Cart & checkout usability research_ e _Cart abandonment rate statistics_ (pesquisa contínua; https://baymard.com).
- Brooke, J. (1996). SUS: a "quick and dirty" usability scale. In: Jordan, P. W. et al. (eds.). _Usability Evaluation in Industry_. Taylor & Francis.
- Deque Systems (2021). _Automated testing study identifies 57 percent of digital accessibility issues_.
- Nielsen, J. (1994). Enhancing the explanatory power of usability heuristics. _Proceedings of CHI '94_, ACM.
- Nielsen, J.; Landauer, T. K. (1993). A mathematical model of the finding of usability problems. _Proceedings of INTERCHI '93_, ACM.
- Nielsen, J. (2000). _Why you only need to test with 5 users_. Nielsen Norman Group.
- W3C (2023). _Web Content Accessibility Guidelines (WCAG) 2.2_.

Avaliações, confiança e comércio eletrônico:

- Askalidis, G.; Malthouse, E. C. (2016). The value of online customer reviews. _Proceedings of the 10th ACM Conference on Recommender Systems (RecSys '16)_.
- Chevalier, J. A.; Mayzlin, D. (2006). The effect of word of mouth on sales: online book reviews. _Journal of Marketing Research_, 43(3), 345–354.
- Gefen, D.; Karahanna, E.; Straub, D. W. (2003). Trust and TAM in online shopping: an integrated model. _MIS Quarterly_, 27(1), 51–90.
- McKnight, D. H.; Choudhury, V.; Kacmar, C. (2002). Developing and validating trust measures for e-commerce: an integrative typology. _Information Systems Research_, 13(3), 334–359.
- Mudambi, S. M.; Schuff, D. (2010). What makes a helpful online review? A study of customer reviews on Amazon.com. _MIS Quarterly_, 34(1), 185–200.
- Spiegel Research Center (2017). _How online reviews influence sales_. Northwestern University.
- Kohavi, R.; Tang, D.; Xu, Y. (2020). _Trustworthy Online Controlled Experiments_. Cambridge University Press.

Segurança e operação:

- OWASP. _Application Security Verification Standard (ASVS) 5.0_; _OWASP Top 10_ (edição vigente).
- Shostack, A. (2014). _Threat Modeling: Designing for Security_. Wiley.
- Beyer, B. et al. (2016). _Site Reliability Engineering_. O'Reilly (capítulos de SLO e alertas por sintoma).
- Kleppmann, M. (2017). _Designing Data-Intensive Applications_. O'Reilly (idempotência, filas e consistência).

Legislação:

- Brasil. Lei 8.078/1990 (Código de Defesa do Consumidor), art. 49 (arrependimento).
- Brasil. Decreto 7.962/2013 (comércio eletrônico), art. 4º (resumo do contrato, atendimento eletrônico, resposta em 5 dias).
- Brasil. Lei 13.709/2018 (LGPD).
- Google Search Central. _Review snippet (Review, AggregateRating) structured data guidelines_.
