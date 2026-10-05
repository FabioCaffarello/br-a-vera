import { sql } from 'drizzle-orm';
import { sqliteTable, text } from 'drizzle-orm/sqlite-core';

/**
 * Metadados operacionais do banco.
 *
 * Guarda quando o schema foi criado e sob qual versão da aplicação — o que o
 * `bravera doctor` reporta e o que torna um arquivo de banco identificável fora
 * do contexto que o gerou.
 */
export const appMetadata = sqliteTable('app_metadata', {
  key: text('key').primaryKey(),
  value: text('value').notNull(),
  updatedAt: text('updated_at')
    .notNull()
    .default(sql`(strftime('%Y-%m-%dT%H:%M:%fZ','now'))`),
});

export const APP_METADATA_KEYS = {
  SCHEMA_INITIALISED_AT: 'schema_initialised_at',
  SCHEMA_INITIALISED_BY: 'schema_initialised_by',
} as const;

/**
 * Barrel de schemas.
 *
 * Cada contexto declara suas tabelas em `src/<ctx>/infra/db/drizzle/*.schema.ts`
 * e reexporta aqui. As migrations, porém, ficam num diretório único
 * (`packages/core/migrations`): o drizzle-kit mantém um journal linear, e o
 * SQLite tem um único escritor — migrations por contexto seriam uma ordem
 * paralela que o banco não tem como honrar.
 *
 * ⚠️ **Cada tabela entra nas duas listas: na reexportação nominal e no objeto
 * `schema`.** O drizzle-kit descobre tabela varrendo os *exports* deste arquivo
 * — um spread dentro do objeto passa despercebido, ele reporta "No schema
 * changes" e a migration não sai. E o objeto é o que chega ao
 * `drizzle(client, { schema })`: tabela fora dele não existe para `db.query.*`.
 * O `schema-barrel.spec.ts` cobra as duas direções.
 */
export const schema = {
  appMetadata,
};

export type Schema = typeof schema;
