# ADR-0004 — Drizzle ORM sobre `@libsql/client` (SQLite local)

**Status:** aceito · **Data:** 2026-09-02 (herdada do marketflix)

## Contexto

Requisito: SQLite local, um usuário, um processo escritor. A referência FC3 usa Sequelize (MySQL em
produção, SQLite em teste) com migrations via Umzug. Candidatos: Sequelize, Prisma, Drizzle,
Kysely, SQL puro.

Restrição decisiva: `IUnitOfWork.do<T>(fn: (uow) => Promise<T>)` é **assíncrono**. O driver
`better-sqlite3` só oferece transações **síncronas** — um `await` dentro de `db.transaction(fn)`
faz a transação fechar antes do trabalho terminar. É um bug silencioso esperando acontecer num
sistema que grava agregados compostos por várias tabelas.

## Decisão

**Drizzle ORM + `@libsql/client`**, apontando para `data/bravera.db` na raiz do repositório
(sobreposto por `BRAVERA_DB_URL`).

- `@libsql/client` roda o mesmo formato SQLite local e expõe `transaction()` assíncrona.
- Drizzle define schema em TypeScript, gera migrations SQL revisáveis (`npm run db:generate`), e não
  impõe runtime pesado nem geração de cliente.
- Mappers explícitos (`toPersistence` / `toEntity`) mantêm o domínio livre do ORM.
- Os schemas ficam com seus contextos (`src/<ctx>/infra/db/drizzle/*.schema.ts`); as migrations, num
  diretório único (`packages/core/migrations`), porque o journal do drizzle-kit é linear e o SQLite
  tem um escritor só.

Pragmas na abertura: `journal_mode=WAL`, `foreign_keys=ON`, `busy_timeout=5000`, `synchronous=NORMAL`.

## Consequências

**Positivas:** UoW assíncrona sem gambiarra; migrations em SQL legível e versionado; tipos inferidos
do schema; sem binário nativo compilado por plataforma.

**Negativas:** Drizzle não tem *identity map* nem *lazy loading* — agregados compostos exigem mapper
explícito (o que, aqui, é uma vantagem); transações aninhadas exigem tratamento manual na UoW
(`UnitOfWorkLibsql` distingue aninhamento real de concorrência por `AsyncLocalStorage`).

## Alternativas rejeitadas

- **Sequelize + sqlite3:** traz `sequelize-typescript` com decorators (conflito com a
  [ADR-0003](./0003-di-manual-sem-nestjs.md)) e uma camada pesada para um banco de arquivo único.
- **Prisma:** geração de cliente, engine binária e um modelo que puxa o desenho na direção do
  schema, não do domínio.
- **better-sqlite3 + Kysely:** rápido, mas o problema da transação síncrona permanece.
