# @br-a-vera/web

Aplicação Next.js 16 (App Router), Tailwind v4 e shadcn/ui.

```bash
npm run dev          # da raiz do repositório — sobe em http://localhost:3000
npm run build:web
```

## O que existe hoje

| Rota              | O que faz                                                             |
| ----------------- | --------------------------------------------------------------------- |
| `/`               | Início: diz que a fundação está de pé e aponta o diagnóstico.         |
| `/health`         | O diagnóstico do ambiente — as mesmas checagens do `bravera doctor`.  |
| `GET /api/health` | O mesmo `DiagnosticReport`, em JSON e sem envelope. `503` só em `FAIL`. |

**Telas de domínio ainda não existem**, e é de propósito: elas entram quando o domínio existir. A
navegação em `app/layout.tsx` só lista rota que já existe — link para página futura seria 404
disfarçado de funcionalidade.

## Onde as coisas ficam

```
src/instrumentation.ts   boot: container, migrations, validate()
src/app/                 rotas (App Router)
src/components/          apresentação — recebe dado por prop, nunca monta dependência
src/components/ui/       componentes do shadcn/ui
src/lib/errors/          mapError e os invólucros de borda
src/lib/presenters/      modelo do domínio → dado que a tela consome
src/lib/server/          o que só pode rodar no servidor (`server-only`)
src/lib/health.ts        cor e código HTTP de cada estado do diagnóstico
```

**Boot.** `src/instrumentation.ts` roda uma vez, antes da primeira requisição: abre o container,
aplica as migrations pendentes sobre a conexão dele e chama `validate()`, que resolve todo provider
registrado — um token sem provider ou um ciclo vira erro de boot, e não uma requisição que falha três
telas adiante. O import do bootstrap é dinâmico e vem depois de checar `NEXT_RUNTIME`, porque o
arquivo é carregado em todos os runtimes e o bootstrap arrasta `node:fs`, o libsql e o `server-only`.
O diretório das migrations vem de `resolveMigrationsFolder()`, do composition root — nunca de
`import.meta.url`, que o bundler resolve em tempo de build.

**Container.** `src/lib/server/container.ts` é a única porta da web para o container, e importa
`server-only`: um `'use client'` distraído mandaria conexão e casos de uso para o browser. O guard
mora aqui, e **não** no barrel de `@br-a-vera/composition`, porque fora da condição `react-server`
esse pacote lança no import — e o `bravera` roda em Node puro. O container em si é singleton em
`globalThis` (ver `getContainer`), para o Fast Refresh não abrir uma conexão nova a cada edição.

**Erros.** `mapError` (`src/lib/errors/map-error.ts`) é a única função que decide o que cada erro de
domínio significa na borda HTTP. Em volta dela, `withErrorMapping` para Server Actions (devolve
`ActionResult`), `withRouteErrorMapping` para Route Handlers e `orNotFound` para Server Components.
`InsufficientEvidenceError` responde **200** e tem braço próprio no `ActionResult`: o sistema tem o
direito de não saber, e um 4xx transformaria resultado legítimo em defeito aparente. Os invólucros
chamam `unstable_rethrow` antes de mapear, porque `redirect()` e `notFound()` sinalizam por exceção.

**Presenters.** `Presenter<Model, View>` e `toPaginatedView` são a base. Server Component renderiza o
que o presenter devolveu, nunca o agregado: `Decimal` não atravessa a serialização do RSC, e valor
numérico chega à tela com a procedência junto. Decimal vira texto por
`@br-a-vera/composition/format/decimal`, nunca por `Number()`.

## O que já está decidido aqui

- **Fronteira tem gate.** A regra `componente-nao-alcanca-o-container` do dependency-cruiser recusa
  um componente que importe o barrel do composition root, o container, o banco ou os tokens.
  Vocabulário de apresentação (`@br-a-vera/composition/diagnostics/format`) segue permitido.
- **Diagnóstico é compartilhado.** As checagens vivem em `packages/composition/src/diagnostics/`;
  duas listas seriam duas verdades sobre o mesmo ambiente. Símbolo, rótulo e resumo vêm de lá; só a
  cor e o código HTTP são daqui.
- **Cores de estado são semânticas** (`--color-status-fail`, não `--color-red-600`), em
  `app/globals.css`.
- **`next.config.ts`**: `transpilePackages` para os workspaces internos (consumidos como fonte, sem
  build) e `serverExternalPackages` para `@libsql/client` e os coletores.
- **`export const runtime = 'nodejs'`** em tudo que toca o banco ou o `process`.
- **Sem `next/font`**: o repositório precisa buildar offline.
- **Sem `eslint-config-next`**: o lint é o flat config da raiz, e fronteira tem um dono só.
- **`agentRules: false`**: as instruções para agentes são as do `CLAUDE.md` da raiz.

## Duas pegadinhas

- **O alias `@/`** está em `apps/web/tsconfig.json`, em `tsconfig.base.json` (o que o
  dependency-cruiser lê) e em `vitest.config.ts`. Mexer em um sem os outros faz o gate parar de
  enxergar arestas.
- **`next-env.d.ts` não é versionado**: referencia `.next/types/`, que só existe depois do build. Por
  isso o `typecheck` deste workspace é `next typegen && tsc --noEmit`.

Next 16 muda API e convenção em relação à maioria das referências. A documentação da versão
instalada está em `node_modules/next/dist/docs/`, resolvida a partir deste diretório.
