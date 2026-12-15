# Identidade, acesso, segurança e LGPD

> Regras de identidade (módulo `identity`), acesso, segurança e LGPD. Parte do [`AGENTS.md`](../../AGENTS.md), que prevalece em caso de conflito; leia antes de mexer no código da área.

## Conta e identidade

- Uma tabela de usuários com papéis: `CLIENTE`, `ARTISTA`, `ADMIN`, `OPERADOR_PRODUCAO`. Um artista também pode comprar.
- `/conta/*` exige sessão; `/creatorzone/*` exige `ARTISTA` aprovado; `/adm/*` exige `ADMIN` ou `OPERADOR_PRODUCAO` (permissões finas) e **2FA (TOTP)**.
- Carrinho anônimo em cookie, mesclado à conta no login (ver [Carrinho e frete](catalogo-e-carrinho.md#carrinho-e-frete)).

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
- Dados sensíveis (CPF/CNPJ, chave Pix) cifrados em coluna (`*_enc`), com chave fora do banco (`DATA_ENCRYPTION_KEY`, ver [Cadastro do artista](artistas.md#cadastro-do-artista-módulo-creator)).
- Pedidos e ledger nunca são apagados; na exclusão de conta (LGPD) o usuário é anonimizado.
- Toda ação administrativa gravada em `audit_logs` (imutável), consultada em `/adm/auditoria` (só ADMIN): mais recentes primeiro, 50 por página, filtro por área (prefixo da ação) e busca pelo id do registro ou trecho da ação; mostra autor (nome e e-mail, "Sistema" sem autor) e o antes/depois.
- LGPD (`/conta/privacidade`): **exportação** em JSON montada em `app/_lib/personal-data.ts` só com as APIs públicas e a sessão da pessoa (conta, pedidos com endereço e pagamentos; artista: perfil com documento e Pix mascarados e artes), baixada no navegador por Server Action (nada fica gravado). **Exclusão** = anonimização (`closeMyAccount` do identity): só cliente (artista e equipe saem pelo atendimento), sem pedido em andamento (`hasOpenOrders`: tudo ENTREGUE, CANCELADO, EXPIRADO ou REEMBOLSADO) e confirmando o próprio e-mail; troca nome por "Conta excluída" e e-mail por `excluida-<id>@anonimo.invalid` (nos pedidos, apaga também o CPF e o celular), apaga senha, 2FA, sessões e links mágicos, marca `users.anonymized_at`, audita sem o e-mail antigo e publica `usuario.anonimizado` (cart apaga o carrinho; ordering troca o `customer_email` dos pedidos, que ficam pela obrigação fiscal). Sem marketing no MVP, não há consentimento a pedir.
- Políticas em `/politicas/trocas|privacidade|cookies` (texto em `app/(loja)/politicas/[politica]/page.tsx`, com a data de atualização); só cookies necessários (sessão do Better Auth, `ps_cart`, `ps_cep`), sem banner de consentimento. O rodapé da loja mostra as políticas e a identificação da empresa (nome, CNPJ, endereço e e-mail) a partir do remetente do `/adm/frete`: sem ele cadastrado, o rodapé fica sem CNPJ.
- CDC e Decreto 7.962/2013: CNPJ e endereço no rodapé, resumo do pedido antes da confirmação, confirmação imediata, canal de atendimento, direito de arrependimento.
- Segredos apenas em variáveis de ambiente; `.env*` nunca commitado (manter `.env.example` atualizado). `npm audit` no CI, Dependabot, CodeQL e _secret scanning_ ainda **não** estão ligados: sprint 1 do [`plano.md`](../../plano.md#s1-cadeia-de-suprimentos-e-repositório-sprint-1).
