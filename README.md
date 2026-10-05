# br-a-vera

Plataforma privada de **análise e diligência política**: coleta local de fontes públicas, fatos com
procedência em SQLite, motores determinísticos, leitura interpretativa separada e um cockpit Next.js.

> **Estado:** fundação. A arquitetura foi herdada do marketflix e o domínio dele foi removido
> ([ADR-0002](docs/adr/0002-fundacao-herdada-do-marketflix.md)). O domínio político é o próximo
> passo — ver o [roadmap](docs/plan/10-roadmap.md).

## A ideia

> **Nenhuma afirmação sem procedência.**

Todo valor carrega de onde veio — observado numa fonte, declarado por alguém, calculado, suposto ou
interpretado — e isso é tipo, não convenção ([ADR-0006](docs/adr/0006-provenance-obrigatoria.md)).
Um valor interpretado não alimenta um cálculo. Quando não há base para concluir, o resultado é
`INSUFFICIENT_EVIDENCE`, e a tela diz o que falta.

## Rodando

Requer Node ≥ 20.18.

```bash
npm install
npm run verify          # typecheck + lint + arch + testes
npx bravera db migrate  # cria data/bravera.db
npx bravera doctor      # diagnóstico do ambiente
npm run dev             # http://localhost:3000 — /health mostra o mesmo diagnóstico
```

## Estrutura

```
packages/collectors    coleta de fontes externas — HTTP por site, credencial por site, runner
packages/core          domínio, aplicação e infraestrutura — TypeScript puro
packages/composition   composition root — container de DI, providers, diagnóstico
apps/cli               binário `bravera` — determinístico, sem IA
apps/web               Next.js — App Router, Tailwind v4, shadcn/ui
tools/                 gates: fronteiras de arquitetura e a regra de ponto flutuante, com prova
docs/                  plano, ADRs e o diário
```

As fronteiras entre esses pacotes são gate, e não convenção: `npm run arch:check` roda 14 regras
sobre o código real, e `npm run arch:test` prova que cada uma pega a violação que promete.

## Documentação

- [`CLAUDE.md`](CLAUDE.md) — comandos, fronteiras e regras inegociáveis
- [`docs/plan/ESTADO.md`](docs/plan/ESTADO.md) — onde o trabalho está
- [`docs/plan/README.md`](docs/plan/README.md) — a arquitetura, e como acrescentar contexto e fonte
- [`docs/plan/PADROES-HERDADOS.md`](docs/plan/PADROES-HERDADOS.md) — o que o marketflix resolvia e
  pode ser recriado
- [`docs/adr/`](docs/adr/README.md) — as decisões
