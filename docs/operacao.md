# Operação

> Roteiros de operação em produção: segredos, troca de chaves, recuperação de acesso e retenção de dados. Ambientes e deploy em [`deploy.md`](deploy.md); regras de segurança em [`regras/identidade-e-seguranca.md`](regras/identidade-e-seguranca.md). Sprint 2 do [`plano.md`](../plano.md) (S3).

## Segredos

Nenhum segredo fica no repositório: todos são variáveis de ambiente nos painéis abaixo. O GitHub Actions não guarda segredo de produção (só a variável `RENDER_WORKER_URL` do keepalive). Guarde uma cópia de cada um num gerenciador de senhas, porque o painel não mostra o valor de novo.

| Variável                                       | Protege                                                                   | Onde                                      | Como trocar                                                                                                                                                  | Efeito da troca                                                                                   |
| ---------------------------------------------- | ------------------------------------------------------------------------- | ----------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------- |
| `BETTER_AUTH_SECRET`                           | Assinatura das sessões e cifra do segredo do 2FA                          | Vercel                                    | [Roteiro próprio](#better_auth_secret), com `BETTER_AUTH_SECRETS`                                                                                            | Todos entram de novo uma vez; o 2FA continua valendo                                              |
| `DATA_ENCRYPTION_KEY`                          | CPF/CNPJ e chave Pix dos artistas, CPF do comprador nos pedidos (`*_enc`) | Vercel **e** Render (a mesma)             | [Roteiro próprio](#data_encryption_key), com `DATA_ENCRYPTION_KEY_PREVIOUS` e `npm run crypto:reencrypt`                                                     | Nenhum, se seguir o roteiro                                                                       |
| `DATABASE_URL`, `MIGRATION_DATABASE_URL`       | Acesso total ao banco (senha do Supabase)                                 | Vercel (as duas), Render (`DATABASE_URL`) | Supabase → _Project Settings_ → _Database_ → _Reset database password_; atualizar as três variáveis e fazer _Redeploy_ na Vercel e no Render logo em seguida | Site e worker sem banco entre o reset e o redeploy (alguns minutos); os eventos esperam no outbox |
| `MP_ACCESS_TOKEN`, `NEXT_PUBLIC_MP_PUBLIC_KEY` | Cobranças e reembolsos no Mercado Pago                                    | Vercel e Render                           | Painel do Mercado Pago → _Suas integrações_ → aplicação → _Credenciais de produção_ → renovar; atualizar e fazer _Redeploy_                                  | Pagamento indisponível entre a renovação e o redeploy                                             |
| `MP_WEBHOOK_SECRET`                            | Autenticidade dos webhooks de pagamento (assinatura `x-signature`)        | Vercel                                    | Painel do Mercado Pago → _Webhooks_ → gerar nova chave; atualizar e fazer _Redeploy_                                                                         | Webhooks recusados (401) até o redeploy; o Mercado Pago reenvia depois                            |
| `MELHOR_ENVIO_TOKEN`                           | Cotação de frete e compra de etiquetas                                    | Vercel                                    | no painel do Melhor Envio, área de integrações/tokens, gere um token novo; atualizar, _Redeploy_ e revogar o antigo                                          | Nenhum, se o antigo for revogado depois do redeploy                                               |
| `RESEND_API_KEY`                               | Envio de e-mail em nome do domínio                                        | Vercel e Render                           | Resend → _API Keys_ → criar nova; atualizar, _Redeploy_ e apagar a antiga                                                                                    | Nenhum, na mesma ordem                                                                            |
| `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`     | Leitura e gravação das artes e dos arquivos de impressão                  | Vercel e Render                           | Cloudflare → _R2_ → _Manage API tokens_ → criar token novo (só o bucket); atualizar, _Redeploy_, conferir com `npm run storage:check` e apagar o antigo      | Nenhum, na mesma ordem                                                                            |
| `METRICS_TOKEN`                                | `GET /metrics` do worker                                                  | Render (e quem consulta as métricas)      | `openssl rand -base64 32`; atualizar no Render                                                                                                               | Quem consulta precisa do token novo                                                               |
| `SENTRY_DSN`, `NEXT_PUBLIC_SENTRY_DSN`         | Envio de erros ao Sentry (não é segredo forte: o do navegador é público)  | Vercel e Render                           | Sentry → _Client Keys_ → nova chave, desativar a antiga                                                                                                      | Nenhum                                                                                            |

Quando trocar: **na hora** se houver suspeita de vazamento (commit, print, log, máquina perdida); quando alguém com acesso aos painéis deixar o projeto; e numa revisão anual. Depois de qualquer troca, rode `npm run env:check -- web` e `-- worker` com o arquivo de ambiente de produção (ver [`deploy.md`](deploy.md)) e confira os logs da partida do worker.

### `BETTER_AUTH_SECRET`

O Better Auth aceita várias versões do segredo em `BETTER_AUTH_SECRETS` (`versao:segredo`, separadas por vírgula, a primeira é a atual). A atual assina as sessões e cifra o que for gravado dali em diante; o `BETTER_AUTH_SECRET` passa a ser o **legado**, que continua decifrando o segredo do 2FA gravado antes. Coberto pelo teste "troca do BETTER_AUTH_SECRET" em `src/modules/identity/identity.integration.test.ts`.

1. Gere o segredo novo: `openssl rand -base64 32`.
2. Na Vercel (Production), crie `BETTER_AUTH_SECRETS` = `1:<segredo novo>` e **mantenha** o `BETTER_AUTH_SECRET` com o valor antigo. _Redeploy_.
3. Efeito: todas as sessões abertas caem (o cookie era assinado com o antigo) e cada pessoa entra de novo. O 2FA da equipe continua funcionando.
4. Se a troca foi por **vazamento**: quem tem o segredo antigo e uma cópia do banco consegue abrir o segredo do 2FA. Peça a cada pessoa da equipe para desativar e ativar de novo o 2FA em `/conta/seguranca` (o segredo novo é cifrado com a versão atual). Quando todos tiverem feito, troque também o `BETTER_AUTH_SECRET` pelo segredo novo.
5. Na próxima troca, acrescente a versão nova na frente: `2:<mais novo>,1:<novo>`.

Sem o legado, o 2FA gravado antes deixa de abrir e a equipe não entra no `/adm`: nunca apague o `BETTER_AUTH_SECRET` antes do passo 4.

### `DATA_ENCRYPTION_KEY`

Os valores cifrados são AES-256-GCM presos à linha (dado associado). Durante a troca, a chave nova cifra e a antiga (`DATA_ENCRYPTION_KEY_PREVIOUS`) só decifra; o script `npm run crypto:reencrypt` recifra o que falta. Coberto pelos testes "troca da DATA_ENCRYPTION_KEY" nos módulos `creator` e `ordering`.

1. Gere a chave nova: `openssl rand -base64 32`.
2. Na **Vercel e no Render**, crie `DATA_ENCRYPTION_KEY_PREVIOUS` com a chave **antiga** e troque `DATA_ENCRYPTION_KEY` pela **nova**. Faça o _Redeploy_ dos dois em seguida: enquanto um estiver na chave antiga, ele não lê o que o outro gravar com a nova.
3. Rode a recifragem a partir da sua máquina, com um arquivo de ambiente de produção que **nunca** é commitado (`.env*` está no `.gitignore`) e que você apaga no fim. Ele precisa de `DATABASE_URL` (a de sessão, porta 5432), `DATA_ENCRYPTION_KEY` (nova) e `DATA_ENCRYPTION_KEY_PREVIOUS` (antiga):
   - simulação: `node --env-file=.env.producao --import tsx scripts/reencrypt.ts`
   - gravação: `node --env-file=.env.producao --import tsx scripts/reencrypt.ts --aplicar`
   - conferência: rode a simulação de novo; tem que dar `0 a recifrar` e `0 com falha` em todas as colunas.
4. Falha (ids listados) é valor que nenhuma das duas chaves abre: **não** siga para o passo 5; investigue a linha.
5. Tire a `DATA_ENCRYPTION_KEY_PREVIOUS` da Vercel e do Render e faça o _Redeploy_.
6. Guarde a chave antiga no gerenciador de senhas enquanto existir backup do banco feito antes da troca (o backup tem os valores na chave antiga); depois, apague.

O script só simula sem `--aplicar`, pula o que já está na chave atual (pode rodar de novo depois de uma falha) e grava cada linha só se o valor não mudou desde a leitura. Ele nunca imprime o valor decifrado.

## Recuperação de acesso da equipe

- **Senha esquecida, com 2FA ativo**: `/esqueci-a-senha`; o código do autenticador continua exigido no login seguinte.
- **Senha esquecida, sem 2FA**: o link não sai (uma senha por e-mail bastaria para entrar). Toda conta da equipe deve ativar o 2FA logo no primeiro acesso ao `/adm`, que já exige isso.
- **Autenticador perdido**: use um dos códigos de recuperação mostrados na ativação do 2FA (cada um vale uma vez) e ative o 2FA de novo em `/conta/seguranca`.
- **Autenticador e códigos perdidos**: outro ADMIN, com o 2FA ativo, tira o 2FA da conta:
  1. Confira a identidade **fora do sistema** (videochamada ou presencialmente). Um e-mail ou mensagem pedindo não basta: é exatamente o que um invasor faria.
  2. Com o ambiente de produção (só `DATABASE_URL`), rode `npm run identity:reset-2fa -- <email> --por <seu-email> --motivo "<como a identidade foi conferida>"`. O script recusa: o próprio e-mail, quem autoriza sem ser ADMIN com 2FA, motivo curto e conta sem 2FA.
  3. O 2FA sai, as sessões da conta são encerradas e a ação vai para a auditoria (`identity.segundo_fator_redefinido`, com quem autorizou e o motivo).
  4. A pessoa entra com a senha e o `/adm` exige ativar o 2FA de novo, já no primeiro acesso.
- **Senha, autenticador e códigos perdidos** (AS6, 16/12/2026): o mesmo roteiro acima, com `--senha` no fim do comando. Além do `DATABASE_URL`, o script precisa das variáveis do e-mail e do Better Auth de produção (`BETTER_AUTH_URL`, `BETTER_AUTH_SECRET`, `MAIL_FROM`, `RESEND_API_KEY`). Ele tira o 2FA e manda à pessoa o link de senha nova (vale 30 min), autorizado pelo ADMIN que rodou o comando; equipe sem 2FA continua sem receber o link pelo "esqueci a senha". A auditoria registra `passwordLink: true`. Se o link vencer, repita o comando com `--senha`: com o 2FA já tirado, ele só autoriza um link novo (`identity.link_de_senha_autorizado`).
- **O único ADMIN perdeu tudo**: não há outro para autorizar. Mantenha **pelo menos dois** ADMIN com 2FA.

## Retenção de dados pessoais

| Dado                                            | Prazo                                                                                          | Base                                                  | Onde é aplicado                                                                               |
| ----------------------------------------------- | ---------------------------------------------------------------------------------------------- | ----------------------------------------------------- | --------------------------------------------------------------------------------------------- |
| Conta (nome, e-mail, senha, 2FA)                | Enquanto a pessoa quiser                                                                       | Execução do contrato (LGPD art. 7º, V)                | Exclusão em `/conta/privacidade` (anonimização)                                               |
| Endereços guardados (`/conta/enderecos`)        | Até a pessoa apagar ou excluir a conta                                                         | Execução do contrato (LGPD art. 7º, V)                | Apagados na anonimização (`usuario.anonimizado` → ordering)                                   |
| Pedidos, notas fiscais e pagamentos             | 5 anos, mesmo após a exclusão da conta (sem e-mail)                                            | Obrigação legal (CTN art. 173 e 174; CDC)             | Pedidos nunca são apagados; a anonimização tira e-mail, CPF e celular                         |
| Registros de acesso (sessão com IP e navegador) | 6 meses depois de a sessão vencer (também na exclusão da conta: a sessão vence, não é apagada) | Marco Civil da Internet (Lei 12.965/2014, art. 15)    | Job de retenção do worker (`purgeExpiredAuthData`), de hora em hora                           |
| Links de e-mail (confirmação, senha, acesso)    | Até vencer (10 min a 24 h)                                                                     | Necessidade                                           | Job de retenção do worker                                                                     |
| Falhas de login                                 | 1 dia, ou até o fim do bloqueio                                                                | Segurança (legítimo interesse)                        | Job de retenção do worker                                                                     |
| Chamados do atendimento (`/ajuda/contato`)      | 5 anos depois de encerrados; na exclusão da conta, ficam sem nome e e-mail                     | Exercício de direitos (CDC art. 27; LGPD art. 7º, VI) | Job de retenção do worker (`purgeOldTickets`); anonimização (`usuario.anonimizado` → support) |
| Carrinho sem conta                              | 60 dias parado                                                                                 | Necessidade (o cookie `ps_cart` também vale 60 dias)  | Job de retenção do worker (`purgeAbandonedCarts`)                                             |
| Contadores de rate limit (IP)                   | 1 dia                                                                                          | Segurança                                             | Job do worker (`purgeRateLimits`)                                                             |
| Logs de aplicação                               | 1 hora (Vercel Hobby) e 7 dias (Render)                                                        | Segurança e operação                                  | Retenção dos provedores; o Better Stack (sprint 5) terá prazo próprio, a definir              |
| Auditoria (`audit_logs`)                        | Indefinido (imutável)                                                                          | Prestação de contas (LGPD art. 6º, X)                 | Sem e-mail nem documento em claro                                                             |

Os prazos legais são a leitura atual do projeto; confirme com assessoria jurídica antes de encurtá-los.

## Monitoramento e alertas

Trilha completa em [`plano-observabilidade.md`](plano-observabilidade.md). A sprint 3 entregou a OB1 (saber que caiu) e a OB2 (saber qual erro e de qual deploy). Os alertas vão para o e-mail e para o canal `#alertas` do Discord. A URL do webhook do Discord é segredo: fica só nos painéis do Better Stack e do Sentry.

### O que o sistema oferece

- **`GET /health` do worker** é profundo. Responde 503, sem corpo, se:
  - o banco não responde a um `SELECT 1` em 2 s; ou
  - o worker não dá sinal de vida há mais de 2 min. Os sinais são uma volta do loop da fila ou um handler concluído.

  O Render usa o mesmo caminho: com 15 s de falha, tira a instância do tráfego; com 60 s, reinicia o worker. Um worker travado se recupera sozinho, e o monitor externo avisa do mesmo jeito.

- **Check-in `worker-jobs` no Sentry** a cada ciclo dos jobs (1 min), com margem de 5 min. Se o worker parar ou hibernar, o Sentry avisa sem depender do uptime.
- **Versão (`release`)** = commit, no Sentry e em toda linha de log (`release`): `VERCEL_GIT_COMMIT_SHA` no site e `RENDER_GIT_COMMIT` no worker. Para saber qual deploy trouxe um erro, compare a versão da issue com o histórico de deploys.
- **Source maps do navegador**: sobem no build da Vercel (`SENTRY_AUTH_TOKEN`, `SENTRY_ORG`, `SENTRY_PROJECT`) e saem do bundle publicado. Sem o token o build não gera os mapas.
- **Sem dado pessoal no Sentry**: o SDK não coleta usuário, cookie, corpo nem query string (`SENTRY_DATA_COLLECTION`). O `scrubEvent` (`src/shared/telemetry.ts`) tira as chaves sensíveis dos logs e os e-mails de mensagens, extras e breadcrumbs.

### Configuração (uma vez, nos painéis)

**Sentry** (projeto do site e do worker):

1. _Settings → Security & Privacy_: ligue **Prevent Storing of IP Addresses** e o **Data Scrubber** com os padrões. A política de privacidade promete que o Sentry não guarda IP.
2. _Settings → Auth Tokens_: crie um token de organização. Na Vercel (_Production_ e _Preview_), defina:
   - `SENTRY_AUTH_TOKEN`;
   - `SENTRY_ORG` (o slug da organização);
   - `SENTRY_PROJECT` (o slug do projeto do site).

   No próximo deploy, o log do build mostra o envio dos source maps.

3. _Alerts → Create Alert → Issues_, com ambiente `production` e ação "e-mail + Discord":
   - issue nova;
   - issue que volta depois de resolvida (regressão);
   - mais de 20 eventos da mesma issue em 1 h.
4. _Crons_: o monitor `worker-jobs` aparece sozinho depois do primeiro check-in do worker. Ligue o alerta de check-in perdido (e-mail + Discord).
5. Integração com o Discord: _Settings → Integrations → Discord_, ou um webhook do canal `#alertas` numa regra de alerta.

**Better Stack** (_Uptime_; plano gratuito, confira e registre os limites na O2 do plano):

1. _Integrations_: adicione o webhook do Discord (`#alertas`) e o e-mail da equipe. Política: avisar depois de **2 falhas seguidas** e avisar também quando voltar.
2. Monitores HTTP a cada 3 min, de pelo menos duas regiões:

   | Monitor       | URL                                      | Espera                                               |
   | ------------- | ---------------------------------------- | ---------------------------------------------------- |
   | `loja-fora`   | `https://pasterstick.com.br/`            | 2xx com o texto "o que é humano vale ainda mais"     |
   | `loja-fora`   | `https://pasterstick.com.br/adesivos`    | 2xx                                                  |
   | `worker-fora` | `<RENDER_WORKER_URL>/health`             | 2xx (timeout de 30 s: o Render pode estar acordando) |
   | `banco-fora`  | `https://pasterstick.com.br/sitemap.xml` | 2xx com o texto `/adesivos/` (o sitemap lê o banco)  |

3. **Keepalive**: com o monitor do `/health` a cada 3 min, o worker não hiberna (são menos de 15 min sem tráfego). Mantenha o workflow `keepalive-worker.yml` mesmo assim até o monitor completar uma semana sem falso alarme; depois, ele pode sair.
4. **Teste de propósito**: no Render, troque a `DATABASE_URL` do worker por um banco inexistente (ou suspenda o serviço). O alerta `worker-fora` precisa chegar em até 5 min, e o de volta precisa chegar sozinho quando desfizer a troca.

### Roteiros

**`loja-fora`** (crítico): a `/` ou a `/adesivos` falharam 2 vezes seguidas.

1. Abra o site em outra rede (celular sem Wi-Fi). Se abrir, pode ser falso alarme do monitor ou de uma região só.
2. Vercel → _Deployments_: veja se o último deploy falhou ou se é o que quebrou. Se for, use _Instant Rollback_ para o deploy anterior.
3. Vercel → _Logs_ (guardados só 1 h no Hobby): procure `erro na requisição`. O Sentry tem o mesmo erro, com a versão.
4. Se a página de status da Vercel ou do Supabase mostrar incidente, espere e acompanhe.

**`worker-fora`** (crítico): o `/health` falhou 2 vezes ou o check-in `worker-jobs` não chegou.

1. Render → serviço `paster-stick-worker` → _Events_ e _Logs_: veja se houve reinício, deploy com falha ou erro na partida (`Ambiente do worker` lista as variáveis que faltam).
2. Se o `/health` dá 503 com o processo de pé, veja os logs. Erro de banco leva ao roteiro `banco-fora`. Log parado num handler indica que ele travou: o Render reinicia sozinho em 60 s, e o evento volta pelo retry.
3. Nada se perde com o worker fora: os eventos esperam no outbox. Quando ele voltar, confira o `/adm/fila` (dead letter) e o `GET /metrics` (`oldestPendingSeconds` caindo).

**`banco-fora`** (crítico): o `/sitemap.xml` não traz os produtos, ou o `/health` dá 503 pelo banco.

1. Supabase → _Project_: veja se o projeto está pausado ou com incidente, e a página de status do Supabase.
2. Confira se a senha do banco mudou sem atualizar a `DATABASE_URL` (ver [Segredos](#segredos)).
3. Com o banco de volta, o site e o worker reconectam sozinhos. O worker processa o que ficou no outbox.

**`erro-novo`** (médio): issue nova ou regressão no Sentry, em produção.

1. Abra a issue: a versão diz qual deploy trouxe o erro, e a stack (com source maps) diz onde.
2. Se afeta compra, pagamento ou acesso, trate como alta prioridade: corrija ou faça rollback do deploy.
3. Se é ruído (extensão do navegador, bot), marque como _Ignored_ com o motivo, para não gastar a cota.
