# ADR-0001 — Monorepo com npm workspaces

**Status:** aceito · **Data:** 2026-09-02 (herdada do marketflix; revisada em 2026-10-04)

## Contexto

O repositório abriga coisas com ciclos de vida e dependências muito diferentes: coleta externa
(`fetch`, cookies, credenciais, rate limit), o domínio (TypeScript puro, testável sem servidor), um
CLI Node e uma aplicação Next.js (JSX, React Server Components).

Unificar isso num único `tsconfig` significa lutar com o resolver do Next a cada import, e misturar
no mesmo pacote código que fala HTTP com o mundo externo, regra de negócio e renderização.

## Decisão

npm workspaces com três pacotes e duas aplicações:

- `packages/collectors` — coleta de fontes externas: HTTP por site, credencial por site, definições
  declarativas de coletor. Não conhece domínio nem banco ([ADR-0008](./0008-coletores-como-folha.md)).
- `packages/core` — domínio, aplicação e infraestrutura. Sem dependência de framework.
- `packages/composition` — composition root: container e providers, compartilhado pelas duas apps.
- `apps/cli` — binário `bravera`, sem IA no caminho de dados ([ADR-0009](./0009-cli-deterministico.md)).
- `apps/web` — Next.js: UI, actions, route handlers.

As apps consomem os pacotes pelo **fonte** (`exports` apontando para `.ts`, `transpilePackages` no
Next, `tsx` no CLI), sem passo de build intermediário.

## Consequências

**Positivas:** fronteira física entre coleta, domínio e framework; `vitest` roda sobre
`packages/core` sem tocar em Next; o CLI não arrasta React; o domínio não arrasta transporte HTTP.

**Negativas:** um nível de indireção a mais; `npm install` na raiz; imports ficam
`@br-a-vera/core/...` em vez de `@/core/...`; cinco `package.json` para manter em sincronia.

## Alternativa rejeitada

App Next único com `src/core`, `src/collectors` e scripts em `scripts/`. Mais simples de começar,
mas a fronteira vira convenção — e convenção não sobrevive a seis meses de pressa. Pior: o CLI
passaria a depender do Next para existir, o que contradiz a [ADR-0009](./0009-cli-deterministico.md).
