import { type Client, createClient, type Transaction } from '@libsql/client';
import { drizzle, type LibSQLDatabase } from 'drizzle-orm/libsql';

import { schema, type Schema } from './schema';

export type Db = LibSQLDatabase<Schema>;
export type { Client, Transaction };

export interface Database {
  readonly db: Db;
  readonly client: Client;
  readonly url: string;
  close(): Promise<void>;
}

export interface PragmaState {
  journalMode: string;
  foreignKeys: boolean;
  busyTimeout: number;
  synchronous: number;
}

/** URLs de memória não têm arquivo, e portanto não têm WAL. */
function isInMemory(url: string): boolean {
  return url === ':memory:' || url.startsWith('file::memory:');
}

/**
 * Abre o banco com os pragmas que o projeto exige.
 *
 * - `foreign_keys = ON` — vem **desligado** por padrão no SQLite. É o que faz
 *   "nenhum fato sem snapshot" ser garantido pelo banco, e não só pelo código.
 * - `journal_mode = WAL` — leitura concorrente com escrita, necessário porque
 *   o CLI escreve enquanto a aplicação web lê.
 * - `busy_timeout` — absorve contenção curta em vez de falhar de imediato.
 * - `synchronous = NORMAL` — seguro sob WAL e muito mais rápido.
 */
export async function openDatabase(options: {
  url: string;
  busyTimeoutMs?: number;
}): Promise<Database> {
  const { url, busyTimeoutMs = 5000 } = options;
  const client = createClient({ url });

  if (!isInMemory(url)) {
    await client.execute('PRAGMA journal_mode = WAL');
  }
  await client.execute('PRAGMA foreign_keys = ON');
  await client.execute(`PRAGMA busy_timeout = ${busyTimeoutMs}`);
  await client.execute('PRAGMA synchronous = NORMAL');

  return {
    db: drizzle(client, { schema }),
    client,
    url,
    close: async () => {
      client.close();
    },
  };
}

/** Estado efetivo dos pragmas. Usado por `bravera doctor`. */
export async function readPragmas(client: Client): Promise<PragmaState> {
  const [journal, foreignKeys, busyTimeout, synchronous] = await Promise.all([
    client.execute('PRAGMA journal_mode'),
    client.execute('PRAGMA foreign_keys'),
    client.execute('PRAGMA busy_timeout'),
    client.execute('PRAGMA synchronous'),
  ]);

  return {
    journalMode: String(journal.rows[0]?.['journal_mode'] ?? 'unknown'),
    foreignKeys: Number(foreignKeys.rows[0]?.['foreign_keys'] ?? 0) === 1,
    busyTimeout: Number(busyTimeout.rows[0]?.['timeout'] ?? 0),
    synchronous: Number(synchronous.rows[0]?.['synchronous'] ?? -1),
  };
}

/**
 * Cópia consistente do banco, sem parar a aplicação.
 *
 * `VACUUM INTO` funciona sob WAL e produz um arquivo já compactado — o banco
 * guarda o produto do trabalho (julgamentos, anotações, evidências) e não está
 * no git.
 */
export async function backupDatabase(client: Client, destination: string): Promise<void> {
  await client.execute({
    sql: 'VACUUM INTO ?',
    args: [destination],
  });
}
