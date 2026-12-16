# Política de segurança

A Paster Stick vende pela internet e guarda dados de clientes e artistas. Levamos a sério qualquer relato de vulnerabilidade.

## Como relatar

Use o **relato privado do GitHub**: aba _Security_ deste repositório → _Report a vulnerability_. O relato fica visível só para quem mantém o projeto.

**Não** abra _issue_ pública, PR ou comentário com detalhes de uma vulnerabilidade antes da correção.

Inclua, se puder:

- a URL ou o arquivo afetado;
- os passos para reproduzir;
- o impacto que você vê (o que um atacante conseguiria);
- como prefere ser creditado, se quiser.

## Prazos

| Etapa                                 | Prazo                                    |
| ------------------------------------- | ---------------------------------------- |
| Confirmação de recebimento            | até 3 dias úteis                         |
| Avaliação inicial (gravidade, escopo) | até 10 dias úteis                        |
| Correção de falha crítica ou alta     | o quanto antes, com aviso a quem relatou |

Se a falha expuser dados pessoais, seguimos a LGPD (art. 48): comunicação à ANPD e às pessoas afetadas.

## Escopo

Dentro:

- o site em https://pasterstick.com.br e as áreas `/conta`, `/creatorzone` e `/adm`;
- o webhook de pagamento e o worker da fila;
- o código deste repositório.

Fora:

- serviços de terceiros (Mercado Pago, Melhor Envio, Vercel, Render, Supabase, Cloudflare, Resend): relate ao próprio fornecedor;
- negação de serviço por volume, spam e engenharia social;
- relatos só de ferramenta automática, sem impacto demonstrado (ex.: cabeçalho ausente sem exploração).

## Testes permitidos

Teste só com a **sua própria conta**. Não acesse, altere nem apague dado de outra pessoa, não faça compras com cartão de terceiros e não rode varredura ativa contra a produção. Pesquisa feita de boa-fé dentro destas regras não será tratada como abuso.
