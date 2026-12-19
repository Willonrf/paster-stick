# Modelo de ameaças

> STRIDE (Shostack, _Threat Modeling_, 2014) dos quatro fluxos que movimentam dinheiro ou dado pessoal. Feito em 16/12/2026 (sprint 2, S2 do [`plano.md`](../../plano.md)); revise quando um desses fluxos mudar ou entrar um fluxo novo de dinheiro. Revisão contra o ASVS em [`asvs.md`](asvs.md); CSP em [`csp.md`](csp.md).

**STRIDE**:

- **S**: falsificação de identidade;
- **T**: adulteração;
- **R**: repúdio;
- **I**: vazamento de informação;
- **D**: negação de serviço;
- **E**: elevação de privilégio.

## Ativos

| Ativo                                                          | Onde está                                                                   | Por que importa                                      |
| -------------------------------------------------------------- | --------------------------------------------------------------------------- | ---------------------------------------------------- |
| Dinheiro: cobrança, reembolso, repasse ao artista              | Mercado Pago (cobrança e reembolso), Pix manual (repasse), `ledger_entries` | Perda direta                                         |
| Conta da equipe (ADMIN, OPERADOR_PRODUCAO)                     | `users`, `sessions`, `two_factors`                                          | Reembolsa, cancela, paga repasse, altera papéis      |
| Dado pessoal: e-mail, endereço, CPF do comprador, celular      | `orders`, `users`, `saved_addresses` (CPF cifrado em `buyer_document_enc`)  | LGPD                                                 |
| Dado do artista: CPF/CNPJ e chave Pix                          | `artist_profiles` (cifrados, `*_enc`)                                       | LGPD; a chave Pix é o destino do dinheiro            |
| Artes originais                                                | R2, bucket privado                                                          | Propriedade do artista; vazamento antes da curadoria |
| Segredos (`BETTER_AUTH_SECRET`, `DATA_ENCRYPTION_KEY`, tokens) | Vercel e Render ([`operacao.md`](../operacao.md))                           | Abrem todos os outros                                |

## Fronteiras de confiança

1. **Navegador ↔ site** (Vercel): tudo o que vem do navegador é hostil: formulários, Server Actions, cookies e cabeçalhos.
2. **Mercado Pago ↔ webhook** (`/api/webhooks/payment`): a internet inteira alcança a rota; só a assinatura separa o Mercado Pago de um impostor.
3. **Navegador ↔ R2**: o upload vai direto ao bucket com URL assinada; o servidor só vê o arquivo depois.
4. **Site e worker ↔ banco** (Supabase): mesma credencial nos dois lados; o worker roda no Render.
5. **Equipe ↔ `/adm`**: usuários internos, mas a conta pode ser roubada. O desenho supõe sessão comprometida possível.

## 1. Checkout e pagamento

Carrinho → `/checkout` (conta criada na página) → `placeOrder` → `payWithPix`/`payWithCard` → página do pedido.

| STRIDE | Ameaça                                                | Mitigação existente                                                                                                                                              | Lacuna                                                                          |
| ------ | ----------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------- |
| T      | Mudar o preço, o desconto ou o frete no navegador     | Preço só no servidor: o cliente manda SKU e quantidade; o total visto é conferido no `placeOrder`; o pedido guarda o snapshot                                    | —                                                                               |
| T      | Pagar um pedido e confirmar outro                     | A cobrança nasce ligada ao pedido; o status muda só pelo evento do pagamento consultado na API (fluxo 2)                                                         | —                                                                               |
| I      | Ver o pedido de outra pessoa (IDOR)                   | Pedido de outra conta é tratado como inexistente (404); teste de autorização                                                                                     | —                                                                               |
| I      | Dados do cartão no servidor                           | Brick do Mercado Pago em iframe (PCI SAQ A): número, validade e CVV nunca passam pelo site                                                                       | —                                                                               |
| T, I   | Script injetado no checkout lê ou altera o formulário | CSP com **nonce** e `'strict-dynamic'` no `/checkout` e no `/conta` (desde 16/12/2026, [`csp.md`](csp.md)); React escapa a saída                                 | Vitrine estática segue com `'unsafe-inline'` (sem formulário de pagamento nela) |
| D      | Criar pedidos em massa                                | Pedido não pago expira (job do worker, EXPIRADO); o uso do cupom só conta no `pedido.pago`, então pedido aberto não segura cupom; rate limit no cupom e no frete | Não há limite por conta para criar pedidos; observar antes de agir              |
| R      | Cliente nega a compra                                 | `order_status_history`, pagamento consultado no Mercado Pago (id guardado), e-mail a cada etapa                                                                  | —                                                                               |

## 2. Webhook de pagamento

`POST /api/webhooks/payment` ← Mercado Pago.

| STRIDE | Ameaça                                     | Mitigação existente                                                                                                                                                | Lacuna                               |
| ------ | ------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------ |
| S      | Impostor avisa "pagamento aprovado"        | HMAC-SHA256 do `x-signature` com `MP_WEBHOOK_SECRET`, comparação em tempo constante; o corpo nunca é confiado: o pagamento é **consultado na API** do Mercado Pago | —                                    |
| T      | Replay de uma notificação verdadeira       | `ts` com tolerância de 10 min; idempotência por `payment_id` e por `processed_events`: repetir não muda nada                                                       | —                                    |
| D      | Enxurrada de requisições forjadas          | Rate limit por IP **antes** da assinatura (não chega a consultar a API)                                                                                            | —                                    |
| I      | Erro devolve detalhe interno               | Resposta só com o status; o detalhe vai para o log (sem dado pessoal) e o Sentry                                                                                   | —                                    |
| R      | Divergência entre o Mercado Pago e o banco | Eventos no outbox com reprocessamento; dead letter em `/adm/fila`                                                                                                  | Conciliação periódica (A1, sprint 9) |

## 3. Upload de arte

Artista (ou equipe, na arte da casa) → URL assinada → PUT direto no R2 → confirmação → inspeção → curadoria → derivados (worker).

| STRIDE | Ameaça                                             | Mitigação existente                                                                                                                                                     | Lacuna                                                                                                                  |
| ------ | -------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------- |
| T      | Enviar executável ou HTML disfarçado de PNG        | Tipo detectado pelos **bytes** (PNG, PDF, SVG), nunca pela extensão; tamanho e formato conferidos na confirmação; até 50 MB                                             | —                                                                                                                       |
| E, I   | SVG com script roubar a sessão de quem abre a arte | Original servido **só do R2** (outra origem, sem cookie do site), por URL assinada de 5 min e como anexo; a vitrine é PNG/WebP gerado no servidor com marca d'água (D5) | O SVG passa pelo `sharp` (librsvg) no worker: parser de terceiro com entrada hostil. Mantido atualizado pelo Dependabot |
| I      | Baixar a arte original de outro artista            | Bucket privado; URL assinada só para o dono e a equipe da curadoria; chave do objeto imprevisível                                                                       | —                                                                                                                       |
| D      | Encher o bucket                                    | Limite de 50 MB por arquivo; só artista com cadastro feito pede URL; a URL vale 10 min                                                                                  | Sem rate limit no pedido de URL nem cota por artista; observar o uso do R2                                              |
| R      | Artista nega o termo de licença                    | Versão do termo aceita gravada a cada envio (N4)                                                                                                                        | —                                                                                                                       |

## 4. `/adm` e repasse

Equipe → `/adm` (pedidos, cancelamento e reembolso, catálogo, curadoria, artistas, repasse, papéis, fila).

| STRIDE | Ameaça                                                              | Mitigação existente                                                                                                                                                                                                                            | Lacuna                                                                          |
| ------ | ------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------- |
| S      | Senha da equipe vazada                                              | 2FA obrigatório para entrar no `/adm`; bloqueio progressivo do login; "esqueci a senha" não sai para equipe sem 2FA; sem link mágico para a equipe                                                                                             | —                                                                               |
| S, E   | Sessão roubada (computador aberto, cookie copiado)                  | Sessão da equipe vence 12 h após o login, mesmo em uso; **login recente** (15 min, senha + 2FA) para reembolso, papéis, repasse, chave Pix completa e, desde 16/12/2026, **comissão do artista**                                               | —                                                                               |
| E      | Operador de produção fazer ação de ADMIN                            | RBAC checado no proxy, no layout (`guardArea`) e no caso de uso (`authorize`); inventário de Server Actions no CI                                                                                                                              | —                                                                               |
| S, T   | Sessão roubada de **artista** trocar a chave Pix e desviar repasses | Desde 16/12/2026, trocar os dados de repasse exige login recente; a troca vai para a auditoria com os valores mascarados e, desde 19/12/2026, avisa o artista por e-mail (AS3), como a troca de senha, de e-mail (no antigo) e o 2FA desligado | —                                                                               |
| T      | Alterar o histórico para esconder uma ação                          | `audit_logs`, `ledger_entries` e `payouts` só aceitam INSERT (trigger); pedidos nunca são apagados                                                                                                                                             | —                                                                               |
| R      | "Não fui eu que reembolsei"                                         | Toda ação administrativa em `audit_logs`, com o autor; a sessão guarda IP e navegador por 6 meses                                                                                                                                              | —                                                                               |
| I      | Equipe ver CPF e chave Pix sem necessidade                          | Tela, auditoria e exportação só com o valor mascarado; chave Pix completa só para ADMIN, com login recente, na hora de pagar                                                                                                                   | —                                                                               |
| E      | ADMIN que perdeu o 2FA ser recuperado por engenharia social         | `npm run identity:reset-2fa` exige **outro** ADMIN com 2FA, motivo escrito e vai para a auditoria ([`operacao.md`](../operacao.md#recuperação-de-acesso-da-equipe))                                                                            | Conferir a identidade fora do sistema (videochamada) é procedimento, não código |

## 5. Central de atendimento

Qualquer pessoa, com ou sem conta → `/ajuda/contato` → chamado com protocolo; equipe → `/adm/atendimento` (desde 19/12/2026, [`atendimento.md`](../regras/atendimento.md)).

| STRIDE | Ameaça                                                                     | Mitigação existente                                                                                                                                           | Lacuna                              |
| ------ | -------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------- |
| S, D   | Usar o formulário para mandar e-mail a terceiros (spam pelo nosso domínio) | O e-mail do protocolo não leva o texto nem o nome digitados, só protocolo e assunto; rate limit `atendimento` por IP e por e-mail de destino; campo-armadilha | Captcha só se o spam aparecer (L-c) |
| D      | Robô enchendo a fila da equipe                                             | Campo-armadilha (descarta sem avisar), rate limit por IP e por conta                                                                                          | Idem                                |
| I      | Ler o chamado de outra pessoa (IDOR) ou as notas internas                  | Chamado de outra conta é 404 (teste E2E e de integração); a tela e a exportação do cliente não trazem as notas                                                | —                                   |
| T      | Ligar o chamado ao pedido de outra pessoa                                  | O pedido é procurado só entre os da própria conta; sem conta, não há pedido                                                                                   | —                                   |
| R      | "Não respondi porque não chegou"                                           | Prazo de 5 dias visível na fila e no painel; respostas e encerramentos em `audit_logs` (sem o texto)                                                          | —                                   |

## Correções feitas com este modelo (16/12/2026)

- Login recente para **trocar os dados de repasse** (artista), **mudar a comissão** (ADMIN) e **excluir a conta** (cliente): eram ações sensíveis sem a exigência.
- CSP com nonce nas páginas sensíveis ([`csp.md`](csp.md)).
- Exclusão de conta e redefinição do 2FA **vencem** as sessões em vez de apagá-las (registro de acesso do Marco Civil, 6 meses).
- `npm run identity:reset-2fa`: recuperação da equipe que perdeu autenticador e códigos, com outro ADMIN e auditoria.
- ZAP **ativo** mensal no CI, contra o build efêmero ([`asvs.md`](asvs.md#varredura-ativa-zap)).
