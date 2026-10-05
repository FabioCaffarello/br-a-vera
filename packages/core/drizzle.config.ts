import { defineConfig } from 'drizzle-kit';

/**
 * Geração de migrations.
 *
 * `schema` aponta para o barrel, que reexporta as tabelas de cada contexto.
 * `out` é um diretório único — ver o comentário em `migrator.ts` sobre por que
 * as migrations não são fatiadas por contexto.
 *
 * A URL aqui só serve ao `drizzle-kit push`/`studio`; a aplicação abre o banco
 * por `openDatabase()`, com os pragmas obrigatórios.
 */
export default defineConfig({
  dialect: 'turso',
  schema: './src/shared/infra/db/drizzle/schema.ts',
  out: './migrations',
  dbCredentials: {
    url: process.env['BRAVERA_DB_URL'] ?? 'file:../../data/bravera.db',
  },
  strict: true,
  verbose: true,
});
