import { sql } from 'drizzle-orm';

import type { Database } from './client';
import { appMetadata } from './schema';

/**
 * Leitura do estado do schema — quantas migrations foram aplicadas e o que o
 * banco registra sobre si mesmo.
 *
 * Separado de `migrator.ts` porque ler o estado é consulta e migrar é escrita:
 * quem só diagnostica não deveria arrastar o migrador — e o drizzle-kit junto —
 * para dentro do grafo. A `/health` depende disto.
 */

/** Quantas migrations o drizzle já aplicou neste banco. */
export async function countAppliedMigrations(database: Database): Promise<number> {
  const result = await database.client.execute(
    "SELECT count(*) AS total FROM sqlite_master WHERE type = 'table' AND name = '__drizzle_migrations'",
  );

  if (Number(result.rows[0]?.['total'] ?? 0) === 0) {
    return 0;
  }

  const applied = await database.db.get<{ total: number }>(
    sql`SELECT count(*) AS total FROM __drizzle_migrations`,
  );

  return Number(applied?.total ?? 0);
}

export async function readAppMetadata(
  database: Database,
): Promise<Record<string, string>> {
  const rows = await database.db.select().from(appMetadata);
  return Object.fromEntries(rows.map((row) => [row.key, row.value]));
}
