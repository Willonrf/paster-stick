# Central de atendimento

> Regras do atendimento ao cliente (módulo `support`, L1 do [`plano.md`](../../plano.md)). Parte do [`AGENTS.md`](../../AGENTS.md), que prevalece em caso de conflito; leia antes de mexer no código da área.

## Chamado

- **Quem abre**: qualquer pessoa, em `/ajuda/contato` (no rodapé, na `/ajuda`, em "Minha conta" e na página do pedido, com o assunto e o pedido já escolhidos). Logado, valem o nome e o e-mail da conta, e o cliente pode ligar **um dos próprios pedidos** (pedido de outra pessoa é tratado como inexistente). Sem conta, nome e e-mail são digitados e não há pedido.
- **Assuntos**: dúvida, meu pedido, troca ou defeito, arrependimento (7 dias), sou artista, outro (`TICKET_SUBJECTS`).
- **Protocolo**: `#A` + o número do chamado (`support_tickets.number`, a partir de 1001), mostrado na tela e enviado por e-mail. Nas URLs, sem o `#`: `/conta/atendimento/A1001`.
- **Status** (`nextStatus` em `support/domain/ticket.ts`):

| De                                   | Ação            | Para           |
| ------------------------------------ | --------------- | -------------- |
| ABERTO                               | equipe assume   | EM_ATENDIMENTO |
| ABERTO, EM_ATENDIMENTO ou RESPONDIDO | equipe responde | RESPONDIDO     |
| RESPONDIDO                           | cliente escreve | ABERTO         |
| ABERTO ou EM_ATENDIMENTO             | cliente escreve | (não muda)     |
| qualquer um, menos ENCERRADO         | equipe encerra  | ENCERRADO      |
| ENCERRADO                            | qualquer ação   | recusada       |

- A resposta da equipe deixa RESPONDIDO; a mensagem nova do cliente reabre a espera (ABERTO). Encerrado não volta: o cliente abre outro chamado.
- **Prazo**: 5 dias para responder (Decreto 7.962/2013, art. 4º, V), contados de `awaiting_since` (a primeira mensagem do cliente ainda sem resposta). Na fila da equipe, o selo "Vence em 1 dia" aparece no 4º dia e "Prazo vencido" no 5º; o painel do `/adm` mostra as contagens (`countSupportQueue`).
- **Arrependimento**: com o assunto "Arrependimento" e um pedido ENTREGUE há até 7 dias (CDC, art. 49; a data vem do histórico do pedido), a tela mostra a orientação da devolução; fora do prazo, ou com o pedido ainda não entregue, mostra o caminho certo (análise do caso, defeito em 90 dias, cancelamento antes da impressão). O reembolso continua pela equipe.

## Equipe

- `/adm/atendimento` (ADMIN e OPERADOR_PRODUCAO, com 2FA): fila por filtro (aguardando, o mais antigo primeiro; respondidos; encerrados), chamado com a conversa, link para o pedido e as ações **assumir**, **responder** (vai por e-mail), **nota interna** (só a equipe vê, não muda o status nem o prazo) e **encerrar**.
- Assumir, responder e encerrar vão para `audit_logs` (`atendimento.assumido`, `atendimento.respondido`, `atendimento.encerrado`), sem o texto da conversa.

## E-mails

- Saem pelos eventos (`atendimento.aberto` e `atendimento.respondido` → `notification`), um por evento.
- O e-mail do protocolo **não leva o texto nem o nome digitados**: quem abre sem conta escolhe o endereço de destino, e o formulário não pode servir para mandar texto qualquer a qualquer pessoa. Leva o protocolo, o assunto e, para quem tem conta, o link do chamado.
- A resposta da equipe vai com o protocolo; o cliente com conta continua a conversa em `/conta/atendimento/A…`, e quem não tem conta abre um novo chamado informando o protocolo.

## Anti-spam (decisão L-c)

- **Campo-armadilha** `site`: fora da tela, `aria-hidden` e sem foco pelo teclado. Se vier preenchido, a action responde "Recebemos a sua mensagem." sem abrir nada.
- **Rate limit** `atendimento` (10 por hora): por IP e por conta (logado) ou por e-mail de destino (sem conta); a resposta do cliente também conta por conta.
- Captcha (Cloudflare Turnstile) só se o spam aparecer: é script e origem nova na CSP.

## Dados pessoais

- Nome, e-mail, pedido e mensagens ficam no chamado. Entram na exportação da LGPD (`chamados`, sem as notas internas).
- Na exclusão da conta (`usuario.anonimizado`), os chamados ficam sem o nome e com o e-mail anonimizado: são o registro da reclamação do consumidor.
- Chamados encerrados há mais de 5 anos são apagados pelo job de retenção (`purgeOldTickets`), com as mensagens (cascata).
