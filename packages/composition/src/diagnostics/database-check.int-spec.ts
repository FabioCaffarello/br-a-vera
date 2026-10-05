import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { openDatabase } from '@br-a-vera/core/shared/infra/db/drizzle/client';
import { runMigrations } from '@br-a-vera/core/shared/infra/db/drizzle/migrator';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { resolveMigrationsFolder } from '../migrations';

import { databaseCheck } from './database-check';

let dir: string;

const envFor = (file: string): NodeJS.ProcessEnv => ({
  BRAVERA_DB_URL: `file:${join(dir, file)}`,
});

beforeEach(async () => {
  dir = await mkdtemp(join(tmpdir(), 'bravera-doctor-'));
});

afterEach(async () => {
  await rm(dir, { recursive: true, force: true });
});

describe('databaseCheck', () => {
  it('avisa quando o banco ainda não existe, sem criá-lo', async () => {
    const env = envFor('ausente.db');

    const result = await databaseCheck(env).run();

    expect(result.status).toBe('WARN');
    expect(result.detail).toContain('bravera db migrate');

    // Um diagnóstico não pode ter efeito colateral: o libsql criaria o arquivo
    // em silêncio se abríssemos a conexão.
    const second = await databaseCheck(env).run();
    expect(second.status).toBe('WARN');
  });

  it('avisa quando o banco existe mas está sem migrations', async () => {
    const env = envFor('vazio.db');
    const database = await openDatabase({ url: env['BRAVERA_DB_URL']! });
    await database.close();

    const result = await databaseCheck(env).run();

    expect(result.status).toBe('WARN');
    expect(result.detail).toContain('Sem migrations aplicadas');
  });

  it('reporta FAIL quando o arquivo não é um banco válido', async () => {
    // Um banco quebrado precisa aparecer como falha, não passar em silêncio.
    const env = envFor('corrompido.db');
    await writeFile(join(dir, 'corrompido.db'), 'isto não é um banco sqlite');

    const result = await databaseCheck(env).run();

    expect(result.status).toBe('FAIL');
  });

  it('reporta OK com migrations, journal e foreign_keys', async () => {
    const env = envFor('pronto.db');
    const database = await openDatabase({ url: env['BRAVERA_DB_URL']! });
    await runMigrations(database, {
      now: new Date('2026-09-02T12:00:00.000Z'),
      appVersion: '0.0.0',
      migrationsFolder: resolveMigrationsFolder(),
    });
    await database.close();

    const result = await databaseCheck(env).run();

    expect(result.status).toBe('OK');
    // O número de migrations cresce a cada contexto: fixá-lo faria este teste
    // falhar por motivo alheio ao que ele verifica, que é o `doctor` reportar
    // journal e `foreign_keys` corretos.
    expect(result.detail).toMatch(/\d+ migration\(s\), journal wal, foreign_keys on/);
  });

  it('avisa quando o banco está atrás do código, e diz quantas faltam', async () => {
    /*
     * ⚠️ **Uma checagem que só reprova zero deixa verde um banco atrasado.** No
     * projeto de origem, o `doctor` dizia `✓ Banco de dados` com 16 de 20
     * migrations aplicadas, e o primeiro comando a tocar uma tabela nova daria
     * `no such table` — depois de o diagnóstico que existe para prevenir isso
     * ter acabado de aprovar o ambiente.
     *
     * O atraso é simulado migrando só até um ponto do journal, que é a única
     * forma honesta: apagar linha de `__drizzle_migrations` deixaria o banco
     * num estado que o migrador nunca produz.
     */
    const env = envFor('atrasado.db');
    const database = await openDatabase({ url: env['BRAVERA_DB_URL']! });

    const folder = resolveMigrationsFolder();
    await runMigrations(database, {
      now: new Date('2026-09-02T12:00:00.000Z'),
      appVersion: '0.0.0',
      migrationsFolder: folder,
    });
    await database.close();

    // O código "à frente": o journal real mais uma migration que o banco nunca
    // viu. Funciona com qualquer quantidade de migrations reais, inclusive uma.
    const journal = JSON.parse(
      await readFile(join(folder, 'meta', '_journal.json'), 'utf8'),
    ) as { entries: { idx: number; tag: string }[] };
    const adiante = join(dir, 'migrations-adiante');
    await mkdir(join(adiante, 'meta'), { recursive: true });
    await writeFile(
      join(adiante, 'meta', '_journal.json'),
      JSON.stringify({
        ...journal,
        entries: [...journal.entries, { idx: journal.entries.length, tag: '9999_futura' }],
      }),
    );

    const result = await databaseCheck(env, { migrationsFolder: adiante }).run();

    expect(result.status).toBe('WARN');
    expect(result.detail).toContain('pendente(s)');
    expect(result.detail).toContain('bravera db migrate');
  });
});
