# Rotina de desempenho

> Passo a passo da medição exigida pela Definição de Pronto do [`AGENTS.md`](../AGENTS.md) para telas novas ou alteradas.

## Rotina de desempenho

A cada implementação que crie ou altere telas, meça as Web Vitals com o Chrome DevTools MCP antes de abrir o PR.

1. Meça o build de produção, nunca o `npm run dev` (a compilação sob demanda distorce LCP e TTFB): `npm run build` e `BETTER_AUTH_URL=http://localhost:3001 MAIL_TRANSPORT=console SHIPPING_QUOTER=tabela PAYMENT_GATEWAY=simulado FILE_STORAGE=local npx next start -p 3001` (com `npm run worker` ao lado para telas que dependem da fila, como o pedido pago).
2. Abra a tela em contexto isolado e emule celular: viewport `412x915x2.625,mobile,touch`, rede **Slow 4G** e CPU **4x**.
3. Rode `performance_start_trace` com cache limpo para ver LCP, CLS e os insights (causas de deslocamento, fases do LCP).
4. Para cada tela, recarregue com `ignoreCache` e rode `evaluate_script` com `sourcePath: scripts/web-vitals.js` (TTFB, FCP, LCP, CLS e o elemento do LCP).
5. Telas logadas: crie uma conta de teste pela interface (nunca a de uma pessoa real); para o `/adm`, ative o 2FA pela tela.
6. Confira o console (`list_console_messages`) sem erros nem avisos novos.

Metas (limiar "bom" do Google, medido na emulação acima):

| Métrica | Meta    | Observação                                                                               |
| ------- | ------- | ---------------------------------------------------------------------------------------- |
| LCP     | ≤ 2,5 s |                                                                                          |
| FCP     | ≤ 1,8 s |                                                                                          |
| CLS     | ≤ 0,1   |                                                                                          |
| TTFB    | ≤ 0,8 s | No Slow 4G ~560 ms são latência emulada; o tempo do servidor deve ficar abaixo de 100 ms |

CLS por troca de fonte: a fonte de reserva do `next/font` usa `local(Arial)`, que não existe no Linux nem na maioria dos Android; até a fonte chegar, o texto sai na `sans-serif` do sistema. Meça o CLS com cache frio (contexto isolado novo) e prefira textos curtos ou linhas fixas onde a quebra empurra o resto da tela (ex.: nome do item do carrinho em uma linha com reticências).

Tela fora da meta não entra no PR sem correção ou justificativa registrada.

**Lighthouse** (meta ≥ 90 em performance e acessibilidade na vitrine `/` e em `/adesivos`), contra o mesmo build de produção, sem dependência no projeto:

```
CHROME_PATH=$(ls -d ~/.cache/ms-playwright/chromium-*/chrome-linux*/chrome | tail -1) \
  npx -y lighthouse@13 http://localhost:3001/ --form-factor=mobile \
  --only-categories=performance,accessibility --throttling.cpuSlowdownMultiplier=<m> \
  --chrome-flags="--headless=new --no-sandbox" --output=json --output-path=lh.json
```

O 4x padrão do Lighthouse supõe uma máquina com `benchmarkIndex` ~1500 (está em `environment.benchmarkIndex` do relatório); o Codespaces fica em ~450–700 e o 4x vira um celular muito mais lento que o de referência (TBT de 3 s). Calibre `m ≈ 4 × benchmarkIndex / 1500` (1,2 no Codespaces). Medição de 09/12/2026 (m = 1,2): vitrine 96–97 e produtos 98 em performance, 100 em acessibilidade, boas práticas e SEO. Em produção, confira com o PageSpeed Insights no domínio real.
