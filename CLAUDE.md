# CLAUDE.md

Instruções para agentes trabalhando neste repositório.

## O que é

Plataforma privada de **análise e diligência política**. Monólito modular: coleta local por CLI →
fatos com procedência em SQLite → motores determinísticos → leitura interpretativa separada →
cockpit Next.js.

⚠️ **Hoje só existe a fundação.** A arquitetura foi herdada do marketflix (um sistema de
*investment intelligence*) e o domínio dele foi removido inteiro
([ADR-0002](docs/adr/0002-fundacao-herdada-do-marketflix.md)). **O domínio político ainda não foi
desenhado**: não invente contexto de negócio sem que o desenho exista. O que o marketflix fazia e
pode ser recriado está em [`docs/plan/PADROES-HERDADOS.md`](docs/plan/PADROES-HERDADOS.md).

**Comece por `docs/plan/ESTADO.md`**: ele diz onde o trabalho parou, o que vem a seguir e as
pegadinhas do ambiente. Depois leia `docs/plan/README.md` para a arquitetura. `docs/adr/` registra as
decisões e por que as alternativas foram rejeitadas.

```
docs/plan/ESTADO.md            o retrato de hoje — reescrito a cada PR, e o único que se reescreve
docs/plan/DIARIO.md            como se chegou até aqui — append-only, nunca reescrito
docs/plan/ARMADILHAS.md        o que já custou caro — ler antes de repetir
docs/plan/IDS.md               o que cada sigla nomeia e onde foi definida
docs/plan/PADROES-HERDADOS.md  o que saiu com o marketflix e não deve sair da memória
docs/plan/10-roadmap.md        o que foi feito e o que vem — `✅` marca o que chegou, e um gate lê isso
```

⚠️ **Não escreva "entra no PR X" sobre um PR já marcado `✅`.** Um comentário que promete o passado
faz o leitor esperar por algo que já existe, e o `forward-references.spec.ts` reprova.

⚠️ **Siglas e nomes do marketflix não valem aqui.** Se encontrar num comentário `AUVP`, ticker,
valuation, carteira, "Fase 4" ou uma sigla como `P25`, ela é resto da origem: corrija, não resolva.

## Comandos

```bash
npm install
npm run verify        # typecheck + lint + arch + testes — antes de qualquer commit
npm run dev           # Next em http://localhost:3000 — migra no boot; /health é o doctor na tela
npm run arch:check    # regras de fronteira sobre o código real
npm run arch:test     # prova que as 14 regras pegam a violação que prometem
npm run lint:test     # prova que a regra de ponto flutuante pega o que promete
npm run lint:fix
npm run test          # vitest em todos os workspaces
npm run typecheck
npm run test:coverage # cobertura — reprova se domain/ cair abaixo de 95%; fora do verify (é lento)
npm run db:generate   # gera a migration a partir do barrel de schemas

npx bravera doctor          # diagnóstico do ambiente — as mesmas checagens da /health
npx bravera doctor --json   # saída estruturada
npx bravera db migrate      # aplica as migrations pendentes
npx bravera db status       # pragmas, migrations aplicadas e metadados do banco
npx bravera db backup --out data/copia.db   # cópia consistente, sem parar a aplicação
npx bravera db reset --force  # destrutivo; sem --force não apaga nada
```

O CLI roda do fonte via `tsx`, sem build. **Códigos de saída são contrato:**
`0` ok · `1` erro · `2` credencial expirada · `3` evidência insuficiente ·
`4` contrato de payload quebrado. Em `--json`, o stdout contém **apenas** o documento JSON; o texto
humano vai para stderr.

**Todo subcomando registrado no CLI precisa aparecer neste arquivo** como `bravera <caminho>`. O
`commands-documented.spec.ts` lê a árvore do commander e reprova o que faltar.

## Estrutura e fronteiras

```
packages/collectors    HTTP por site, credencial por site, coletores declarativos, runner
packages/core          domínio (domain / application / infra) — TypeScript puro
                       contextos: shared (o kernel — o único que existe hoje)
packages/composition   container de DI, providers e diagnóstico compartilhado
apps/cli               binário `bravera` — o caminho de dados é determinístico e sem IA
apps/web               Next.js (App Router, Tailwind v4, shadcn/ui) — ver apps/web/README.md
```

O que CLI e web precisam responder igual mora em `packages/composition`: as checagens do
diagnóstico, a versão do app, onde estão o banco e as migrations. Duas implementações da mesma
pergunta são duas verdades sobre o mesmo ambiente.

Caminho em disco é conhecimento do composition root, resolvido a partir da raiz do repositório
(`findRepositoryRoot`). Nunca por `import.meta.url` em código de aplicação, porque o bundler do Next
resolve isso em tempo de build. Nunca relativo ao cwd, porque o CLI roda de onde o usuário estiver e
o `next dev` roda de `apps/web`.

Regras enforçadas por `npm run arch:check` (dependency-cruiser). Violá-las falha o gate:

- `domain/` não importa de `application/` nem de `infra/`.
- `packages/core` não importa `next`, `react`, `commander`, nem nada de `apps/*` ou dos outros pacotes.
- `packages/collectors` não importa `packages/core` nem `apps/*`. O único contrato de saída é
  `ISnapshotSink`, injetado de fora.
- Contexto A fala com o contexto B apenas por port declarado em `A/application/ports/` ou por
  evento de domínio. Exceção única: `shared`.
- `@libsql/client` e `drizzle-orm` só aparecem em `infra/db`.
- Componente React não importa o composition root; rota do Next não toca infraestrutura.
- Toda dependência usada está no `package.json` do workspace que a usa.

E pelo ESLint: dentro de `domain/` e `application/`, `new Date()` sem argumento, `Date.now()` e
`Math.random()` são **erro**. A data de referência entra por parâmetro (`asOf`, `now`), vinda do
`Clock` injetado.

Como acrescentar um contexto de domínio ou uma fonte de dados: `docs/plan/README.md`.

## Regras de domínio inegociáveis

Estas não são preferências de estilo; são o motivo de o sistema existir. Valem desde já, antes de
existir domínio — e são o que o domínio político vai herdar.

1. **Nenhum número sem procedência.** Todo valor numérico é um `Measurement` com `Provenance`
   (`OBSERVED` / `DECLARED` / `CALCULATED` / `ASSUMED` / `INTERPRETED`). Um input `INTERPRETED`
   nunca alimenta um valor `CALCULATED`. Ver ADR-0006.
2. **Determinístico e interpretativo não se misturam.** Cálculo é código puro e testado.
   Interpretação — narrativa, juízo de conduta, leitura de discurso — é gravada em campos separados
   e marcada como tal.
3. **Dinheiro nunca é `number`, nem na tela.** `Money` sobre decimal; `TEXT` no banco; `REAL`
   proibido. A proibição **não tem asterisco para a apresentação**: `(3.9*0.35).toFixed(2)` dá
   `1.36`, onde a convenção daqui (`ROUND_HALF_UP`) dá `1.37`. Quem converte decimal em texto é
   `@br-a-vera/composition/format/decimal`, e um `no-restricted-syntax` recusa aritmética sobre
   `Number()`/`parseFloat()` — provado por `npm run lint:test`.
4. **Ninguém inventa fato — nem o LLM.** Se o dado não existe, o resultado correto é
   `INSUFFICIENT_EVIDENCE`, que é um estado de domínio, não um erro (código de saída 3, HTTP 200 na
   web). Quando houver agente, a saída é forçada por schema e passa por um validador anti-fabricação
   (ver `PADROES-HERDADOS.md` §2). Numa plataforma de diligência, um fato inventado é uma acusação
   falsa.
5. **A conclusão nunca esconde o raciocínio.** Nenhuma tela exibe uma conclusão sem a decomposição
   que a produziu ao lado.
6. **Tudo é reexecutável.** Reexecutar sobre a mesma entrada, com a mesma regra, precisa dar
   exatamente o mesmo resultado.
7. **Não existe coletor de escrita.** A coleta é somente leitura: não é filtro, é ausência
   (ADR-0007). `SAFE_POST_COLLECTORS` nasce vazia.
8. **A tela nunca finge saber.** O que falta aparece como **o que** falta (não como uma fração), uma
   checagem que não rodou aparece como não checada (e não omitida), e um estado sem quem o resolva diz
   qual comando o resolve.

## Convenções de código

- TypeScript strict, `noUncheckedIndexedAccess`, `verbatimModuleSyntax`. Imports relativos sem
  extensão (`moduleResolution: Bundler`).
- Validação com Zod, preservando o Notification Pattern do FC3 (ADR-0005). Sem `class-validator`,
  sem decorators.
- Testes ao lado do código: `*.spec.ts` (unidade), `*.int-spec.ts` (integração com SQLite real),
  `*.contract-spec.ts` (contra fixtures de payload).
- Agregados de teste vêm de `<Entity>FakeBuilder`, no padrão do FC3; fontes de teste, de
  `FAKE_SITE_PROFILES` (`packages/collectors/src/testing/`).
- Nenhum teste faz chamada de rede. Nunca.
- Nenhuma chamada HTTP ou de LLM dentro de uma transação de banco.
- Comentários em português, como o resto da documentação.

## Fluxo de trabalho

O repositório **não tem remoto**, por decisão: o br-a-vera ainda não foi publicado. Trabalha-se em
`main`; um PR do roadmap pode ganhar branch próprio (`feat/<pr>-<slug>`) quando pedir revisão.
**Não adicione remoto nem faça push sem o dono pedir.**

O `.npmrc` do repositório fixa o registry público: o `~/.npmrc` desta máquina aponta para um
Verdaccio local que costuma estar fora do ar.
