# br-a-vera — Arquitetura

> Plataforma privada de **análise e diligência política**: coleta local de fontes públicas, fatos
> com procedência em SQLite, motores determinísticos, leitura interpretativa separada e cockpit
> Next.js.

**Status:** a **fundação** está de pé — herdada do marketflix e despida do domínio dele
([ADR-0002](../adr/0002-fundacao-herdada-do-marketflix.md)). O domínio político ainda não foi
desenhado. Ver [ESTADO](./ESTADO.md) para o retrato de hoje e o [roadmap](./10-roadmap.md) para o
que vem.

---

## A tese que a arquitetura sustenta

> **Nenhuma afirmação sem procedência.**

Num dossiê político, o custo de um fato inventado não é um número errado — é uma acusação falsa. Por
isso a separação entre *o que a fonte diz*, *o que o sistema calcula*, *o que alguém supõe* e *o que
alguém interpreta* não é estilo: é tipo ([ADR-0006](../adr/0006-provenance-obrigatoria.md)). Um
valor interpretado é estruturalmente incapaz de alimentar um cálculo, e um resultado que não tem
base é `INSUFFICIENT_EVIDENCE` — um estado legítimo, não um erro.

## O fluxo, em uma linha

```
CLI ─▶ Coletor ─▶ Snapshot (cru, imutável) ─▶ Normalizador ─▶ Fato (canônico, com procedência)
                                                                    │
                          motores determinísticos ◀─────────────────┘
                                    │
                                    ▼
                    conclusão com decomposição  ─▶  julgamento humano versionado  ─▶  cockpit
                                    ▲
                     LLM (opcional, separado): leitura qualitativa, nunca fato
```

Hoje existe a primeira caixa e meia: o coletor (sem nenhuma fonte registrada) e o banco. O resto é o
domínio a desenhar. As formas que o marketflix usou para cada caixa estão em
[PADROES-HERDADOS](./PADROES-HERDADOS.md).

---

## Os pacotes

```
packages/collectors    HTTP por site, credencial por site, coletores declarativos, runner
packages/core          domínio (domain / application / infra) — TypeScript puro
                       hoje: só o kernel `shared`
packages/composition   container de DI, providers, diagnóstico compartilhado, formatação de decimal
apps/cli               binário `bravera` — doctor, db
apps/web               Next.js (App Router, Tailwind v4, shadcn/ui) — `/` e `/health`
tools/arch             as regras de fronteira e a prova de que pegam o que prometem
tools/lint             a regra de ponto flutuante e a prova dela
```

```mermaid
flowchart TB
    CLI["apps/cli — bravera"] --> COMP
    WEB["apps/web — Next.js"] --> COMP
    COMP["packages/composition<br/>container · providers · diagnóstico"] --> CORE
    COMP --> COL
    subgraph CORE["packages/core — TypeScript puro"]
        APP["application/ — use cases · ports"] --> DOM["domain/ — agregados · VOs · eventos"]
        INF["infra/ — drizzle · in-memory"] -.implementa ports.-> APP
    end
    COL["packages/collectors<br/>registry · runner · http"] -. ISnapshotSink .-> INF
    INF --> DB[("SQLite — data/bravera.db")]
    COL --> SRC["fontes externas (somente leitura)"]
```

**Regra de leitura: as setas nunca sobem.** `core` não conhece `apps/*` nem os outros pacotes.
`domain` não conhece `application` nem `infra`. `collectors` não conhece `core` — recebe um
`ISnapshotSink` injetado, e nem o banco nem o domínio existem do ponto de vista dele
([ADR-0008](../adr/0008-coletores-como-folha.md)).

**Por que `packages/composition` existe:** o container é consumido por dois executáveis. Deixá-lo em
`apps/web` obrigaria o CLI a importar código de outra aplicação — e o CLI passaria a depender do
Next. O que CLI e web precisam responder igual mora aqui: as checagens do diagnóstico, a versão do
app, onde estão o banco e as migrations. Duas implementações da mesma pergunta são duas verdades
sobre o mesmo ambiente.

## As fronteiras, como gate

`npm run arch:check` roda 14 regras do dependency-cruiser sobre o código real, e `npm run arch:test`
prova, contra uma árvore de fixtures com violações deliberadas, que cada uma pega o que promete. Uma
regra nova sem fixture reprova o `arch:test`; uma exclusão sem âncora também.

| Regra | O que proíbe |
|---|---|
| `domain-nao-conhece-application-nem-infra` | domínio importando caso de uso, banco ou HTTP |
| `application-nao-conhece-infra` | caso de uso importando implementação concreta |
| `contexto-nao-atravessa-contexto` | contexto A importando o domínio ou a infra de B (exceção: `shared`) |
| `core-nao-conhece-framework` | `react`, `next`, `commander` em `packages/core` |
| `core-nao-conhece-os-outros-pacotes` | `core` importando `collectors` ou `composition` |
| `driver-de-banco-so-na-infra` | `@libsql/client` e `drizzle-orm` fora de `infra/db` |
| `collectors-e-folha` | `collectors` importando `core`, `composition` ou `apps` |
| `pacotes-nao-conhecem-apps` | qualquer pacote importando `apps/*` |
| `apps-nao-alcancam-infra-de-contexto` | app instanciando repositório de contexto |
| `app-router-nao-alcanca-infra` | rota do Next tocando infraestrutura |
| `componente-nao-alcanca-o-container` | componente React importando o composition root |
| `sem-ciclos` | dependência circular |
| `sem-dependencia-nao-declarada` | pacote usado sem estar no `package.json` do workspace |
| `sem-producao-dependendo-de-dev` | código de produção usando devDependency |

E pelo ESLint: dentro de `domain/` e `application/`, `new Date()` sem argumento, `Date.now()` e
`Math.random()` são erro — a data de referência entra por parâmetro, vinda do `Clock` injetado. Fora
dos specs, aritmética e arredondamento sobre `Number()`/`parseFloat()` são erro — dinheiro é
`Decimal` até virar texto ([ADR-0006](../adr/0006-provenance-obrigatoria.md)).

---

## Como acrescentar um contexto de domínio

```
packages/core/src/<ctx>/
├── domain/              agregados, VOs, eventos, ports de repositório (<agregado>.repository.ts)
├── application/         use cases; ports para outros contextos em application/ports/
└── infra/
    └── db/
        ├── drizzle/     <ctx>.schema.ts, <agregado>.repository-libsql.ts
        └── in-memory/   <agregado>-in-memory.repository.ts
```

1. Schema em `infra/db/drizzle/<ctx>.schema.ts`, reexportado **nas duas listas** do barrel
   `packages/core/src/shared/infra/db/drizzle/schema.ts` — o `schema-barrel.spec.ts` cobra.
2. `npm run db:generate` gera a migration em `packages/core/migrations/` — o `schema-parity.int-spec.ts`
   confere que o banco migrado e o código têm as mesmas tabelas.
3. Providers em `packages/composition/src/modules/<ctx>.providers.ts`, tokens em `tokens.ts`, uma linha
   em `create-container.ts`.
4. Contexto A fala com B por port declarado em `A/application/ports/` ou por evento de domínio — nunca
   importando B. Quem implementa o port é um adapter no composition root.
5. Agregados de teste vêm de `<Entity>FakeBuilder`; testes ao lado do código (`*.spec.ts`,
   `*.int-spec.ts`, `*.contract-spec.ts`).

## Como acrescentar uma fonte de dados

1. Perfil em `DEFAULT_SITE_PROFILES` (`packages/collectors/src/sites.ts`): host, origin, `accept`,
   autenticação (`NONE` · `BEARER` · `API_KEY` · `COOKIE`), intervalo mínimo. Cada esquisitice
   comentada com a razão.
2. Coletor com `defineCollector`: id `vendor.site.nome`, schema de entrada, `request(input)`, payload
   `.strict()`, TTL, custo, `produces`. Registrado em `ALL_COLLECTORS` (`registry.ts`).
3. Fixture de payload real anonimizado e um `*.contract-spec.ts`. **Nenhum teste faz chamada de rede.**
4. Credencial carregada no `CredentialStore` pelo composition root, nunca pelo coletor.
5. `GET` só. Um `POST` de leitura exige entrar em `SAFE_POST_COLLECTORS`, com justificativa
   ([ADR-0007](../adr/0007-coleta-somente-leitura.md)).

---

## Índice

| Doc | Conteúdo |
|-----|----------|
| [**ESTADO**](./ESTADO.md) | **Onde estamos, o que falta e por onde continuar** — ler primeiro |
| [**DIARIO**](./DIARIO.md) | **Como se chegou até aqui** — append-only |
| [**ARMADILHAS**](./ARMADILHAS.md) | **O que já custou caro** — ler antes de repetir |
| [**IDS**](./IDS.md) | O que cada sigla nomeia e onde foi definida |
| [**PADROES-HERDADOS**](./PADROES-HERDADOS.md) | O que saiu do código com o marketflix e não deve sair da memória |
| [10 — Roadmap](./10-roadmap.md) | O que foi feito e o que vem — `✅` marca o entregue, e um gate lê isso |
| [ADRs](../adr/) | Decisões arquiteturais registradas |
