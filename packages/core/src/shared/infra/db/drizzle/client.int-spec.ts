import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { afterEach, describe, expect, it } from 'vitest';

import { backupDatabase, openDatabase, readPragmas, type Database } from './client';
import { runMigrations } from './migrator';
import { MIGRATIONS_FOLDER } from '../../testing/database';
import { countAppliedMigrations, readAppMetadata } from './schema-state';
import { APP_METADATA_KEYS } from './schema';

const NOW = new Date('2026-09-02T12:00:00.000Z');

let open: Database[] = [];
let tempDirs: string[] = [];

async function memoryDatabase(): Promise<Database> {
  const database = await openDatabase({ url: ':memory:' });
  open.push(database);
  return database;
}

async function fileDatabase(name = 'test.db'): Promise<Database> {
  const dir = await mkdtemp(join(tmpdir(), 'bravera-'));
  tempDirs.push(dir);
  const database = await openDatabase({ url: `file:${join(dir, name)}` });
  open.push(database);
  return database;
}

afterEach(async () => {
  await Promise.all(open.map((database) => database.close()));
  await Promise.all(tempDirs.map((dir) => rm(dir, { recursive: true, force: true })));
  open = [];
  tempDirs = [];
});

describe('pragmas', () => {
  it('liga foreign_keys — vem desligado por padrão no SQLite', async () => {
    const database = await memoryDatabase();

    // É o que faz "nenhum fato sem snapshot" valer no banco, não só no código.
    expect((await readPragmas(database.client)).foreignKeys).toBe(true);
  });

  it('aplica WAL em banco de arquivo', async () => {
    const database = await fileDatabase();

    expect((await readPragmas(database.client)).journalMode).toBe('wal');
  });

  it('não tenta WAL em banco de memória', async () => {
    const database = await memoryDatabase();

    // `:memory:` não tem arquivo; forçar WAL ali só produziria ruído.
    expect((await readPragmas(database.client)).journalMode).toBe('memory');
  });

  it('configura busy_timeout e synchronous', async () => {
    const database = await openDatabase({ url: ':memory:', busyTimeoutMs: 7000 });
    open.push(database);

    const pragmas = await readPragmas(database.client);
    expect(pragmas.busyTimeout).toBe(7000);
    expect(pragmas.synchronous).toBe(1); // NORMAL
  });

  it('foreign_keys realmente recusa referência órfã', async () => {
    const database = await memoryDatabase();
    await database.client.execute('CREATE TABLE pai (id TEXT PRIMARY KEY)');
    await database.client.execute(
      'CREATE TABLE filho (id TEXT PRIMARY KEY, pai_id TEXT NOT NULL REFERENCES pai(id))',
    );

    await expect(
      database.client.execute("INSERT INTO filho VALUES ('f1','inexistente')"),
    ).rejects.toThrow(/FOREIGN KEY/i);
  });
});

describe('migrations', () => {
  it('aplica em banco vazio e registra a inicialização', async () => {
    const database = await memoryDatabase();

    expect(await countAppliedMigrations(database)).toBe(0);

    const result = await runMigrations(database, { now: NOW, appVersion: '0.0.0', migrationsFolder: MIGRATIONS_FOLDER });

    expect(result.applied).toBeGreaterThan(0);
    expect(await countAppliedMigrations(database)).toBe(result.applied);

    const metadata = await readAppMetadata(database);
    expect(metadata[APP_METADATA_KEYS.SCHEMA_INITIALISED_AT]).toBe(NOW.toISOString());
    expect(metadata[APP_METADATA_KEYS.SCHEMA_INITIALISED_BY]).toBe('0.0.0');
  });

  it('é idempotente: rodar de novo não aplica nada', async () => {
    const database = await memoryDatabase();
    const first = await runMigrations(database, { now: NOW, appVersion: '0.0.0', migrationsFolder: MIGRATIONS_FOLDER });

    const second = await runMigrations(database, {
      now: new Date('2027-01-01T00:00:00.000Z'),
      appVersion: '9.9.9',
      migrationsFolder: MIGRATIONS_FOLDER,
    });

    expect(second.applied).toBe(0);
    // A primeira inicialização é a que fica: o banco não muda de origem.
    const metadata = await readAppMetadata(database);
    expect(metadata[APP_METADATA_KEYS.SCHEMA_INITIALISED_AT]).toBe(NOW.toISOString());
    expect(metadata[APP_METADATA_KEYS.SCHEMA_INITIALISED_BY]).toBe('0.0.0');
    expect(first.applied).toBeGreaterThan(0);
  });
});

describe('backup', () => {
  it('gera uma cópia consistente, legível de forma independente', async () => {
    const source = await fileDatabase('origem.db');
    await runMigrations(source, { now: NOW, appVersion: '0.0.0', migrationsFolder: MIGRATIONS_FOLDER });

    const destination = join(tempDirs[0]!, 'copia.db');
    await backupDatabase(source.client, destination);

    const copy = await openDatabase({ url: `file:${destination}` });
    open.push(copy);

    expect(await readAppMetadata(copy)).toStrictEqual(await readAppMetadata(source));
  });
});
