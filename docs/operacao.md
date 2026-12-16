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
- **Senha, autenticador e códigos perdidos**: hoje não há ferramenta. Depois do passo acima a conta fica sem 2FA, e equipe sem 2FA não recebe o link de senha (de propósito); não há tela para tirar papéis e o `identity:grant` só acrescenta. Lacuna AS6 em [`seguranca/asvs.md`](seguranca/asvs.md#lacunas).
- **O único ADMIN perdeu tudo**: não há outro para autorizar. Mantenha **pelo menos dois** ADMIN com 2FA.

## Retenção de dados pessoais

| Dado                                            | Prazo                                                                                          | Base                                                 | Onde é aplicado                                                                  |
| ----------------------------------------------- | ---------------------------------------------------------------------------------------------- | ---------------------------------------------------- | -------------------------------------------------------------------------------- |
| Conta (nome, e-mail, senha, 2FA)                | Enquanto a pessoa quiser                                                                       | Execução do contrato (LGPD art. 7º, V)               | Exclusão em `/conta/privacidade` (anonimização)                                  |
| Pedidos, notas fiscais e pagamentos             | 5 anos, mesmo após a exclusão da conta (sem e-mail)                                            | Obrigação legal (CTN art. 173 e 174; CDC)            | Pedidos nunca são apagados; a anonimização tira e-mail, CPF e celular            |
| Registros de acesso (sessão com IP e navegador) | 6 meses depois de a sessão vencer (também na exclusão da conta: a sessão vence, não é apagada) | Marco Civil da Internet (Lei 12.965/2014, art. 15)   | Job de retenção do worker (`purgeExpiredAuthData`), de hora em hora              |
| Links de e-mail (confirmação, senha, acesso)    | Até vencer (10 min a 24 h)                                                                     | Necessidade                                          | Job de retenção do worker                                                        |
| Falhas de login                                 | 1 dia, ou até o fim do bloqueio                                                                | Segurança (legítimo interesse)                       | Job de retenção do worker                                                        |
| Carrinho sem conta                              | 60 dias parado                                                                                 | Necessidade (o cookie `ps_cart` também vale 60 dias) | Job de retenção do worker (`purgeAbandonedCarts`)                                |
| Contadores de rate limit (IP)                   | 1 dia                                                                                          | Segurança                                            | Job do worker (`purgeRateLimits`)                                                |
| Logs de aplicação                               | 1 hora (Vercel Hobby) e 7 dias (Render)                                                        | Segurança e operação                                 | Retenção dos provedores; o Better Stack (sprint 5) terá prazo próprio, a definir |
| Auditoria (`audit_logs`)                        | Indefinido (imutável)                                                                          | Prestação de contas (LGPD art. 6º, X)                | Sem e-mail nem documento em claro                                                |

Os prazos legais são a leitura atual do projeto; confirme com assessoria jurídica antes de encurtá-los.
