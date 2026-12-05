# Paster Stick

Landing page para artistas: o objetivo é levá-los a conhecer a empresa, que produz adesivos com impressão de alta qualidade para que eles criem os próprios produtos e vendam para os fãs.

## Stack e convenções

- Next.js com App Router e TypeScript (versões em `package.json`)
- Use o mínimo de código necessário e siga as convenções atuais do Next.js
- Estilos em CSS puro (`app/globals.css`), sem Tailwind nem outras bibliotecas de UI
- Fontes carregadas via `next/font/google` em `app/layout.tsx`, expostas como `--font-heading` e `--font-body`
- Prefira Server Components; só use `"use client"` quando houver interatividade
- Todo o texto da página é em português (pt-BR)
- A página precisa ser responsiva

## Paleta de cores (variáveis em `app/globals.css`)

| Variável         | Cor                             | Uso                                                     |
| ---------------- | ------------------------------- | ------------------------------------------------------- |
| `--primary`      | `#6D28D9` Roxo Elétrico         | Logo, títulos de destaque, bordas ativas, ícones, links |
| `--primary-dark` | `#4C1D95` Roxo Profundo         | Hover de botões secundários, footer, banners            |
| `--cta`          | `#FACC15` Amarelo Marca-Texto   | Botões de conversão, selos "Novo"/"Mais Vendido"        |
| `--accent`       | `#EC4899` Rosa Chiclete         | Tags, detalhes gráficos, alertas de desconto, badges    |
| `--bg`           | `#FAF8FF` Off-White Papel       | Fundo geral da página                                   |
| `--surface`      | `#FFFFFF` Branco Puro           | Fundo dos cards                                         |
| `--text`         | `#1E1B2E` Berinjela Quase Preto | Títulos, preços, textos longos                          |
| `--muted`        | `#5B5470` Cinza Lavanda Escuro  | Descrições, legendas, metadados                         |
| `--border`       | `#E4DDF7` Lilás Suave           | Contornos de cards, inputs, divisores                   |

## Tipografia

- Títulos: Space Grotesk, Bold 700
- Corpo, botões e navegação: Plus Jakarta Sans, Regular 400 e SemiBold 600

## Comandos

- `npm run dev`: servidor de desenvolvimento em http://localhost:3000
- `npm run build`: build de produção
- `npm start`: serve o build
- `npm run lint`: ESLint (flat config em `eslint.config.mjs`, com `eslint-config-next`)
- `npm run format`: formata o projeto com Prettier

## Git

- Branch principal: `master`
