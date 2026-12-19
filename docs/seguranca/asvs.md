# Revisão OWASP ASVS 5.0, nível 2

> Revisão de 16/12/2026 (sprint 2, S2 do [`plano.md`](../../plano.md)) nos capítulos que o plano pediu: autenticação (V6), sessão (V7), autorização (V8), validação e regra de negócio (V2), arquivos (V5) e API (V4), mais o cabeçalho de segurança do front (V3) por causa da CSP. Cada linha diz o que o sistema faz e onde; o que falta está em [Lacunas](#lacunas). Ameaças por fluxo em [`ameacas.md`](ameacas.md).
>
> O repositório é público: lacuna explorável não vira issue pública antes de corrigida. Ela fica aqui, descrita sem receita de ataque, e entra numa sprint.

Legenda: **ok** = atende; **parcial** = atende com ressalva; **falta** = não atende (ver lacunas).

## V6. Autenticação

| Tema                             | Situação | Como                                                                                                                                                                                                  |
| -------------------------------- | -------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Tamanho mínimo da senha          | ok       | 10 caracteres (`minPasswordLength`), sem regra de composição; o limite máximo é o padrão do Better Auth (128)                                                                                         |
| Senha guardada                   | ok       | Argon2id, 19 MiB e 2 iterações (parâmetros da OWASP), `identity/infra/password.ts`                                                                                                                    |
| Senha vazada ou comum            | ok       | Cadastro, troca e senha nova conferem o Have I Been Pwned por k-anonimato (AS1, `identity/infra/breached-password.ts`); serviço fora do ar não bloqueia (aviso no log)                                |
| Força bruta                      | ok       | Bloqueio progressivo por conta (`login_failures`), rate limit por IP nas actions de login, cadastro e e-mail, e o do Better Auth em `/api/auth/*`                                                     |
| Segundo fator                    | ok       | TOTP com códigos de recuperação; obrigatório para a equipe; o Better Auth limita as tentativas do código                                                                                              |
| Recuperação de senha             | ok       | Link de uso único, 30 min, sem revelar se o e-mail existe; derruba as sessões; não sai para a equipe sem 2FA                                                                                          |
| Recuperação do 2FA               | ok       | Códigos de recuperação; sem eles, `npm run identity:reset-2fa` com outro ADMIN e auditoria                                                                                                            |
| Troca de senha logado            | ok       | `/conta/seguranca`: senha atual + nova (limite `nova-senha` por conta); os outros aparelhos saem (AS2)                                                                                                |
| Aviso de mudança na autenticação | falta    | Senha nova, 2FA desligado e chave Pix trocada não geram e-mail para o dono da conta (AS3)                                                                                                             |
| Enumeração de contas             | parcial  | "Esqueci a senha" e o link mágico não revelam; o cadastro diz "já existe uma conta com este e-mail" (aceito: reduz atrito no checkout, e o rate limit de cadastro limita a varredura)                 |
| Reautenticação em ação sensível  | ok       | `requireRecentLogin` (15 min): reembolso, papéis, repasse, chave Pix completa, e desde 16/12/2026 a troca dos dados de repasse, a comissão e a exclusão da conta; desde 19/12/2026, a troca do e-mail |
| E-mail confirmado                | ok       | Link de confirmação no cadastro; conta compra sem confirmar, mas o e-mail só conta como confirmado depois                                                                                             |

## V7. Sessão

| Tema                              | Situação | Como                                                                                                                                          |
| --------------------------------- | -------- | --------------------------------------------------------------------------------------------------------------------------------------------- |
| Token da sessão                   | ok       | Aleatório do Better Auth, em cookie `HttpOnly`, `Secure`, `SameSite=Lax`; sessão no banco                                                     |
| Fim da sessão no logout           | ok       | O logout apaga a sessão no servidor (teste de integração)                                                                                     |
| Tempo máximo                      | parcial  | Equipe: 12 h desde o login, mesmo em uso. Cliente: padrão do Better Auth (7 dias, renovada com o uso), sem limite absoluto (aceito para loja) |
| Revogação depois de senha nova    | ok       | `revokeSessionsOnPasswordReset`; o reset do 2FA e a exclusão da conta também encerram as sessões                                              |
| Ver e encerrar as sessões abertas | ok       | `/conta/seguranca`: aparelhos conectados (navegador, sistema e datas), "Desconectar" e "Sair de todos os outros aparelhos" (AS4)              |
| CSRF                              | ok       | Server Actions conferem a origem (Next.js); `SameSite=Lax`; `TRUSTED_ORIGINS` explícito                                                       |

## V8. Autorização

| Tema                                   | Situação | Como                                                                                                                                                                 |
| -------------------------------------- | -------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Checagem no servidor, em camadas       | ok       | Proxy (área e papel), layout (`guardArea`) e caso de uso (`authorize`)                                                                                               |
| Toda Server Action valida a sessão     | ok       | `app/_lib/server-actions.test.ts` reprova action sem `getCurrentUser` e fora da lista de públicas                                                                    |
| Acesso a objeto de outra pessoa (IDOR) | ok       | Recurso de outra conta = inexistente (404); testes de autorização por rota                                                                                           |
| Menor privilégio                       | ok       | OPERADOR_PRODUCAO não entra em artistas e repasses, curadoria, catálogo, auditoria nem fila (layouts só ADMIN); a chave Pix completa só para ADMIN, na hora de pagar |
| Ação sensível exige mais               | ok       | 2FA para a equipe e login recente (V6)                                                                                                                               |

## V2. Validação e regra de negócio

| Tema                         | Situação | Como                                                                                                               |
| ---------------------------- | -------- | ------------------------------------------------------------------------------------------------------------------ |
| Validação no servidor        | ok       | Zod em toda Server Action e rota                                                                                   |
| Regra de negócio no servidor | ok       | Preço, desconto, frete e total só no servidor; máquina de estados do pedido no domínio                             |
| Fluxo na ordem certa         | ok       | Transição de pedido validada; `version` (concorrência otimista) nas ações da equipe                                |
| Limite de uso por função     | ok       | Rate limit em login, cadastro, e-mails, cupom, frete, webhook, exportação, URL de upload e criação de pedido (AS5) |
| Dinheiro                     | ok       | Centavos em `integer`, rateio com `allocate`, testes de propriedade                                                |

## V5. Arquivos

| Tema                     | Situação | Como                                                                                                                                      |
| ------------------------ | -------- | ----------------------------------------------------------------------------------------------------------------------------------------- |
| Tipo pelo conteúdo       | ok       | Bytes iniciais (PNG, PDF, SVG), nunca a extensão                                                                                          |
| Tamanho                  | ok       | 50 MB, conferido na confirmação do envio                                                                                                  |
| Nome e caminho           | ok       | A chave do objeto é gerada no servidor (`artes/<usuário>/<uuid>`); o nome do download é saneado                                           |
| Servir arquivo enviado   | ok       | Do R2 (outra origem), por URL assinada de 5 min, como anexo; no armazenamento local de dev, `nosniff` e anexo                             |
| Processar arquivo hostil | parcial  | `sharp` (libvips e librsvg) no worker gera os derivados; sem isolamento além do processo (aceito; dependência atualizada pelo Dependabot) |

## V4. API e serviços

| Tema                   | Situação | Como                                                                                         |
| ---------------------- | -------- | -------------------------------------------------------------------------------------------- |
| Webhook autenticado    | ok       | HMAC do `x-signature`, `ts` com tolerância, pagamento consultado na API, idempotente         |
| Métricas internas      | ok       | `/metrics` do worker só com token Bearer (≥ 32 caracteres, comparação em tempo constante)    |
| Rotas de arquivo local | ok       | `/api/storage/*` responde 404 em produção; em dev, assinatura HMAC com prazo, tipo e tamanho |
| Erros                  | ok       | Sem detalhe interno na resposta; detalhe no log estruturado, sem dado pessoal                |

## V3. Segurança do front

| Tema                    | Situação | Como                                                                                                                                              |
| ----------------------- | -------- | ------------------------------------------------------------------------------------------------------------------------------------------------- |
| CSP                     | parcial  | Nonce e `'strict-dynamic'` em `/checkout`, `/conta`, `/creatorzone` e `/adm`; a vitrine estática segue com `'unsafe-inline'` ([`csp.md`](csp.md)) |
| Clickjacking            | ok       | `frame-ancestors 'none'` e `X-Frame-Options: DENY` (só o PDF do lote abre em iframe do próprio site)                                              |
| HSTS, nosniff, Referrer | ok       | `src/shared/http/security-headers.ts`                                                                                                             |
| Regressão de CSP        | ok       | Todo E2E reprova se o navegador bloquear algo pela CSP (`tests/e2e/support/test.ts`)                                                              |

## Lacunas

| #   | Lacuna                                                                                  | Risco | Proposta                                                                                                                          | Quando                                                                                                                                                                                                                       |
| --- | --------------------------------------------------------------------------------------- | ----- | --------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| AS1 | Senha não é conferida contra vazamentos                                                 | Médio | Consulta ao Have I Been Pwned por k-anonimato (só os 5 primeiros caracteres do hash SHA-1 saem do servidor)                       | **Resolvida** (18/12/2026): hook do Better Auth no cadastro, na troca e na senha nova; sem resposta do serviço, a senha passa e fica o aviso no log (o cadastro do checkout não para); `PASSWORD_BREACH_CHECK=off` só no E2E |
| AS2 | Não há troca de senha com a conta aberta                                                | Baixo | Em `/conta/seguranca` (junto do 2FA): senha atual + nova, derruba as outras sessões                                               | **Resolvida** (18/12/2026)                                                                                                                                                                                                   |
| AS3 | Mudança de senha, desligamento do 2FA e troca da chave Pix não avisam o dono por e-mail | Médio | Eventos novos (`usuario.senha_alterada`, `usuario.2fa_desligado`, `artista.dados_repasse_alterados`) → e-mail pelo `notification` | Sprint 4                                                                                                                                                                                                                     |
| AS4 | Não há lista dos aparelhos conectados                                                   | Baixo | Em `/conta/seguranca`: sessões abertas (navegador e data) e "sair dos outros aparelhos"                                           | **Resolvida** (18/12/2026): só as sessões da própria conta (teste de IDOR)                                                                                                                                                   |
| AS5 | Sem rate limit no pedido de URL de upload e na criação de pedido                        | Baixo | `rateLimit` por usuário nas duas actions                                                                                          | **Resolvida** (16/12/2026): `upload` 30/h e `pedido` 10/h por conta; o inventário das actions reprova a que perder o limite                                                                                                  |
| AS6 | Equipe que perdeu senha, autenticador e códigos não tem como voltar                     | Baixo | Opção `--senha` no `identity:reset-2fa`: envia o link de senha nova junto, autorizado pelo mesmo ADMIN e auditado                 | **Resolvida** (16/12/2026)                                                                                                                                                                                                   |

## Varredura ativa (ZAP)

O ZAP **ativo** (_full scan_) ataca de verdade e roda só contra o build efêmero do workflow `.github/workflows/zap-ativo.yml`, com banco descartável, **nunca contra a produção**:

- uma vez por mês, e à mão (_Actions → ZAP ativo → Run workflow_) em sprint de segurança;
- no PR que mudar a própria varredura (workflow, `scripts/zap-verdict.mjs` ou `.zap/`);
- `scripts/zap-verdict.mjs` reprova alerta de risco médio ou alto que não esteja aceito: o plugin inteiro em `.zap/rules.tsv`, ou só um método e caminho em `.zap/aceites-ativo.tsv` (falso positivo localizado; ocorrência fora do escopo continua reprovando);
- o relatório fica no artefato `zap-ativo` por 30 dias.

Primeira rodada (16/12/2026, PR #45): nenhum achado real. SQL Injection (40018) e NoSQL Injection (40033) nos POST das Server Actions da página de produto são falsos positivos: a resposta RSC muda entre requisições idênticas (ordem do stream), e a comparação booleana do ZAP lê isso como injeção. Reproduzido localmente: `AND 1=1` e `AND 1=2` no `sku` dão resposta idêntica. O SQL é parametrizado e não há MongoDB. O 43 (Source Code Disclosure) no `/_next/image` são duas mensagens de erro 400 do Next. Os três foram aceitos só nesse escopo, e o Anti-CSRF Tokens Check (20012) com o mesmo motivo do 10202. Consequência: a varredura não detecta injeção nas Server Actions; lá a defesa é o SQL parametrizado, o Zod e os testes de integração.

A varredura não entra logada: cobre a superfície pública (vitrine, produto, carrinho, acesso, webhook). As áreas logadas são cobertas pelos testes de autorização e pelo E2E.
