# ESTADO — o retrato de hoje

> **O único documento que se reescreve.** A cada PR, este arquivo passa a descrever o repositório
> como ele está. Como se chegou aqui vai para o [DIARIO](./DIARIO.md); o que custou caro, para as
> [ARMADILHAS](./ARMADILHAS.md).

**Atualizado em:** 2026-10-04 · **Fase:** 0 fechada — fundação herdada · **Próximo:** desenhar o
domínio político (Fase 1 do [roadmap](./10-roadmap.md))

---

## Onde parou

O repositório é o marketflix sem o marketflix: a arquitetura inteira, nenhum domínio
([ADR-0002](../adr/0002-fundacao-herdada-do-marketflix.md)).

```
packages/core          só o kernel `shared` — Entity, AggregateRoot, eventos, Either, Notification,
                       Money/Decimal/Percentage/Ratio/Period, Measurement + Provenance (5 origens),
                       repositório em memória, UnitOfWork libsql, migrator
packages/collectors    registry, runner (cache, rate limit, retry, payload estrito, redação,
                       trava de somente-leitura), HttpClient, CredentialStore por site
                       ⚠️ nenhuma fonte e nenhum coletor registrados
packages/composition   container de DI, providers do kernel e da coleta, diagnóstico, decimal
apps/cli               bravera doctor · bravera db migrate|status|backup|reset
apps/web               /  ·  /health  ·  /api/health
banco                  1 migration (`app_metadata`)
```

`npm run verify`, `npm run test:coverage` e `npm run build:web` estão verdes. `bravera doctor` reporta `PENDING` em **Coletores** — o registry existe,
e sem definição nenhuma não há o que coletar — e é o único `PENDING` esperado.

## O que vem a seguir

**Desenhar o domínio político**, antes de qualquer código de domínio. As perguntas estão na Fase 1 do
[roadmap](./10-roadmap.md); os padrões que o marketflix usou para problemas parecidos estão em
[PADROES-HERDADOS](./PADROES-HERDADOS.md). O contexto do projeto `brasil-a-vera` entra como insumo.

O primeiro código de domínio provavelmente é um par **fonte + contexto de snapshot**: um perfil em
`DEFAULT_SITE_PROFILES`, um coletor, e o contexto de `packages/core` que implementa o
`ISnapshotSink` — que é o que destrava o `CollectorRunner` no container.

## O que existe e não é usado ainda

- `Provenance` `DECLARED` (fato que uma pessoa testemunhou e assina) e `InsufficientEvidenceError`
  (código de saída 3, HTTP 200 na web): prontos para o domínio, sem consumidor.
- `PayloadContractError` (código 4) e `SessionExpiredError` (código 2): mapeados nas duas bordas, sem
  coletor que os produza.
- A regra de lint de ponto flutuante e a meta de 95% de cobertura em `domain/`: valem, e hoje medem
  só o kernel.

## Pegadinhas do ambiente

- **O `~/.npmrc` desta máquina aponta para um Verdaccio em `localhost:4874`**, normalmente fora do
  ar. O `.npmrc` do repositório fixa o registry público, então `npm install` aqui não depende dele.
  Se aparecer `ECONNREFUSED` em `localhost`, alguém apagou o `.npmrc` do projeto.
- **O alias `@/` de `apps/web` está declarado em três lugares**: `apps/web/tsconfig.json` (Next e
  shadcn), `tsconfig.base.json` (que o dependency-cruiser lê) e `vitest.config.ts`. Mexer em um sem
  os outros faz o `arch:check` parar de enxergar arestas — e um gate que não percorre o grafo passa
  vazio.
- **`next-env.d.ts` não é versionado**: ele referencia `.next/types/`, que só existe depois do build.
  Por isso o `typecheck` de `apps/web` é `next typegen && tsc --noEmit`.
- **Este Next é o 16**, com mudanças de API e de convenção em relação às referências comuns. A doc da
  versão instalada está em `node_modules/next/dist/docs/`.
- **`sqlite3 -readonly` falha com erro 14 logo depois de o CLI rodar** — o WAL fica pendente. Para
  consultar sem escrever, copie `bravera.db`, `-wal` e `-shm` para fora e consulte a cópia.
- **`npm install` avisa que 4 pacotes têm install scripts fora do `allowScripts`** (os `esbuild` de
  `tsx` e `drizzle-kit`). O binário vem pelo pacote de plataforma e funciona; o aviso é do npm novo.

## Como rodar

O catálogo de comandos está no [`CLAUDE.md`](../../CLAUDE.md) — ele é a fonte, e um teste prova que
nenhum subcomando registrado ficou de fora dele.

```bash
npm install
npm run verify          # typecheck + lint + arch + testes — antes de qualquer commit
npm run dev             # http://localhost:3000 — migra no boot; /health é o doctor na tela
npx bravera doctor
npx bravera db migrate
```

## Fluxo de trabalho

O repositório **não tem remoto**, por decisão: o br-a-vera ainda não foi publicado. Trabalha-se em
`main`, com um branch por PR do roadmap (`feat/<pr>-<slug>`) quando o trabalho pedir revisão. Quando
houver remoto, este parágrafo muda.
