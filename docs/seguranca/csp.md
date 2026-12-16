# CSP: nonce nas páginas sensíveis

> Avaliação e decisão de 16/12/2026 (achado D8 do [`plano.md`](../../plano.md), sprint 2). Código em `src/shared/http/security-headers.ts` e `app/_lib/proxy.ts`.

## Decisão

**Nonce por requisição, com `'strict-dynamic'`, em `/checkout`, `/conta`, `/creatorzone` e `/adm`.** O resto do site segue com a CSP de antes (`'unsafe-inline'`), definida no `next.config.ts`.

- **Por que só nessas páginas**: o nonce exige renderizar a página a cada requisição. A vitrine (`/`, `/adesivos`, produto, artistas) é estática e rápida por isso, e não tem formulário de pagamento nem dado da conta. As páginas escolhidas **já eram dinâmicas** (leem a sessão), então o nonce não muda como elas são renderizadas.
- **Como**: o proxy gera 16 bytes aleatórios, monta a CSP com `'nonce-…' 'strict-dynamic'` e a põe no cabeçalho da requisição (o Next.js lê dali e marca os scripts dele) e no da resposta. `'strict-dynamic'` deixa entrar o que um script com nonce carrega, que é como o SDK do Mercado Pago e o `security.js` entram. `'unsafe-inline'` e as origens continuam na lista só para navegadores antigos, que não entendem nonce; os atuais os ignoram quando há nonce.
- **Estilos**: continuam com `'unsafe-inline'`. Nonce em `style-src` bloquearia os atributos `style` do React, e injeção de estilo é um risco bem menor que a de script.
- **403**: a `/acesso-negado` é estática; quando o proxy reescreve para ela, a resposta fica com a CSP comum.

## Medição

| Verificação                                               | Resultado                                                                                |
| --------------------------------------------------------- | ---------------------------------------------------------------------------------------- |
| Scripts com nonce no `/checkout` (build de produção)      | 13 de 13; uma CSP só na resposta                                                         |
| XSS simulado (`<img onerror>` injetado)                   | Bloqueado no `/checkout`; executado na `/` (vitrine, sem nonce, como esperado)           |
| E2E completo (138), que reprova qualquer violação de CSP  | 138 passam                                                                               |
| Compra com cartão no Brick real (sandbox do Mercado Pago) | Pagamento aprovado, sem violação de CSP                                                  |
| Lighthouse 13.8, celular, Slow 4G, CPU 6,3x: `/checkout`  | Desempenho 99–100, acessibilidade 100, LCP 0,8 s, CLS 0, TBT 50–90 ms, servidor 13–29 ms |
| TTFB local (mediana de 20)                                | `/checkout` 11 ms; `/entrar` (sem nonce, referência) 6 ms                                |

O custo é desprezível porque as páginas já eram dinâmicas: o proxy só gera o nonce e monta o cabeçalho.

## Cuidados

- **Origem nova no navegador** continua precisando entrar na CSP (`security-headers.ts`). Script novo carregado por `<script>` no HTML precisa vir do Next.js (ganha o nonce) ou de `next/script`.
- **Toda violação de CSP reprova o E2E** (`tests/e2e/support/test.ts`): os specs importam `test` de lá, não de `@playwright/test`.
- **Página sensível nova** fora desses caminhos: acrescente o prefixo em `NONCE_PATHS` e no `matcher` do `proxy.ts`, e confira que ela é dinâmica.
- **Vitrine com nonce** só se ela deixar de ser estática por outro motivo; até lá, `'unsafe-inline'` lá é aceito (alerta 10055 em `.zap/rules.tsv`).
