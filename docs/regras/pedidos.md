# Pedidos, cancelamento e reembolso

> Regras de pedido (módulo `ordering`) e da saga de cancelamento. Parte do [`AGENTS.md`](../../AGENTS.md), que prevalece em caso de conflito; leia antes de mexer no código da área.

## Ciclo de vida do pedido

Máquina de estados explícita no domínio. Toda transição é validada, gravada em `order_status_history`, publica evento e **gera notificação ao cliente**.

```
                   ┌──────────────► CANCELADO ◄──────────────┐
                   │                                         │
CRIADO ──► AGUARDANDO_PAGAMENTO ──► PAGO ──► FATURADO ──► EM_PRODUCAO ──► PRONTO_PARA_ENVIO ──► ENVIADO ──► ENTREGUE
                   │                  │
                   └──► EXPIRADO      └──► REEMBOLSADO
```

| Transição                       | Quem dispara                               | Regra                                                   |
| ------------------------------- | ------------------------------------------ | ------------------------------------------------------- |
| CRIADO → AGUARDANDO_PAGAMENTO   | Sistema, ao gerar cobrança                 | Total recalculado no servidor                           |
| AGUARDANDO_PAGAMENTO → PAGO     | Webhook verificado                         | Idempotente pelo ID do pagamento                        |
| AGUARDANDO_PAGAMENTO → EXPIRADO | Job agendado (worker, a cada 1 min)        | Pix 30 min + 5 min de folga; também CRIADO sem cobrança |
| PAGO → FATURADO                 | Admin (registro de NF-e)                   | Só aqui o pedido vira **pedido de impressão**           |
| FATURADO → EM_PRODUCAO          | Equipe (quadro de produção)                | Primeiro item do pedido vai para IMPRIMINDO             |
| EM_PRODUCAO → PRONTO_PARA_ENVIO | Sistema/Admin                              | Todos os `print_jobs` concluídos                        |
| PRONTO_PARA_ENVIO → ENVIADO     | Equipe (expedição, `pedido.enviado`)       | Exige código de rastreio                                |
| ENVIADO → ENTREGUE              | Equipe (webhook da transportadora pós-MVP) | Confirmação na tela, com a `version` vista              |
| \* → CANCELADO                  | Cliente ou equipe                          | Até FATURADO e sem item impresso; se pago, reembolsa    |
| PAGO/FATURADO → REEMBOLSADO     | Sistema (`pagamento.reembolsado`)          | Reembolso feito fora (painel) ou chargeback             |

- Número do pedido visível ao cliente: `#1001`, `#1002`… (sequência de `orders.number`). Itens gravam o desconto rateado (`discount_cents`) e o valor líquido (`total_cents`, base da comissão); `artist_id`/`commission_bps` são o artista do produto e a comissão do perfil dele **no momento da venda** (N2; porta `ArtistsPort`: `getProductArtists` do catalog + `getArtistCommissions` do creator), nulos nos produtos da casa.
- O checkout exige o carrinho sem itens indisponíveis, frete calculado e o CEP do endereço igual ao do frete. Pede também o **CPF e o celular de quem compra** (`buyer`, conferidos no `ordering`: dígitos verificadores do CPF e telefone com DDD, `normalizePhone` de `src/shared/documents.ts`), preenchidos na compra seguinte com os do último pedido (`getLastBuyerContact`). O CPF fica cifrado em `orders.buyer_document_enc` (AES-256-GCM, dado associado com o id do pedido, gerado no código); o telefone em `buyer_phone`. O `/adm/pedidos/[id]` mostra o celular (link para ligar) e o CPF mascarado; a exportação LGPD sai com os dois mascarados. O formulário envia sem o reset automático do React: recusado no servidor, o cliente não perde o que digitou. Criado o pedido, o carrinho é esvaziado e o cupom sai dele.
- **Endereços guardados** (`/conta/enderecos`, L2; tabela `saved_addresses` do `ordering`, endereço em `jsonb`): até `MAX_SAVED_ADDRESSES` (5) por conta, conferido sob trava por cliente (`pg_advisory_xact_lock`), e um padrão (índice único parcial). O primeiro vira o padrão; apagar o padrão promove o mais novo. Toda operação filtra pelo dono (o id de outra pessoa é tratado como inexistente). No checkout, cada endereço guardado tem "Entregar aqui": calcula o frete pelo CEP dele e preenche o formulário; sem escolha, o guardado do CEP do frete (o padrão primeiro) preenche. Endereço digitado pode ser guardado junto com o pedido ("Guardar este endereço na minha conta", desmarcado; se falhar, o pedido segue). O pedido continua com o próprio snapshot: mudar ou apagar o endereço guardado não mexe em pedido nenhum. Entra na exportação LGPD e sai de vez na anonimização (`usuario.anonimizado`).
- **Idempotência do checkout**: o formulário leva uma `checkoutKey` (UUID gerado ao renderizar o checkout), única por cliente em `orders` (`UQ_orders_checkout_key`, `INSERT … ON CONFLICT DO NOTHING`). Reenvio (duplo clique, duas abas, retry do navegador) devolve o pedido já criado, sem tocar no carrinho; se a criação falhar porque um envio concorrente com a mesma chave venceu, vale o pedido dele.
- `/adm/pedidos`: ADMIN e OPERADOR_PRODUCAO leem (lista com busca por `#número`, nome ou e-mail e atalhos por status); transições só pela equipe com permissão, com confirmação na tela e a `version` que a pessoa viu (mudou no meio do caminho = recusa, sem gravar). Toda transição feita pela equipe grava o autor no histórico e em `audit_logs`.
- NF-e (PAGO → FATURADO, só ADMIN): número + chave de acesso conferidos no adapter manual (44 dígitos, modelo 55, dígito verificador módulo 11, número igual ao da chave), uma nota por pedido. Publica `pedido.faturado` com os itens (base dos `print_jobs` e da comissão).
- O cliente só lê os próprios pedidos e pagamentos (`getCustomerOrder`, `listOrderPayments`): pedido de outro cliente é tratado como inexistente (404).

## Cancelamento e reembolso

- N10: cancelamento livre enquanto o pedido está em CRIADO, AGUARDANDO_PAGAMENTO, PAGO ou FATURADO **e** nenhum item saiu da fila de impressão (`hasPrintingStarted` do `production`: etapa diferente de NA_FILA ou falha registrada). Depois disso, só por defeito (atendimento, pós-MVP).
- Cliente: botão "Cancelar pedido" na página do pedido (só o próprio pedido; o motivo é "Cancelado pelo cliente."). Equipe (ADMIN e OPERADOR_PRODUCAO): em `/adm/pedidos/[id]`, com motivo de 3 a 300 caracteres e auditoria (`ordering.pedido_cancelado`). Os dois com confirmação e a `version` vista.
- O caso de uso grava CANCELADO e publica `pedido.cancelado` na mesma transação; a saga compensa: `payment.compensar_cancelamento` reembolsa o pagamento aprovado e cancela as cobranças abertas (idempotente: só age no que está APROVADO ou PENDENTE); `production.cancelar_impressoes` marca `canceled_at` nos itens não concluídos (saem do quadro e não se movem mais; histórico com `CANCELADO`); `pricing.libera_uso_cupom` marca `released_at` no uso do cupom (upsert: vale mesmo se chegar antes do `pedido.pago`), que deixa de contar nos limites.
- Pix pago enquanto o cliente cancelava: o `pagamento.aprovado` encontra o pedido CANCELADO, o `ordering` ignora e o `payment.cancelar_pendentes` reembolsa sozinho.
- O pedido cancelado fica CANCELADO (o reembolso aparece nos pagamentos). REEMBOLSADO é só para devolução feita fora do sistema (painel do Mercado Pago ou chargeback) com o pedido em PAGO/FATURADO; depois da impressão, vai para a dead letter para a equipe decidir.
- Pedido FATURADO cancelado: a NF-e precisa ser cancelada na Sefaz (até 24 h) ou ter nota de devolução; a confirmação na tela avisa. O estorno da comissão sai pelo `payout` (ver [Comissão e repasse](artistas.md#comissão-e-repasse)).
