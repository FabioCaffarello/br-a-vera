import { access, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { EXIT_CODE } from '../exit-codes';
import { run } from '../run';

class Capture {
  chunks: string[] = [];
  write(chunk: string): boolean {
    this.chunks.push(chunk);
    return true;
  }
  get text(): string {
    return this.chunks.join('');
  }
}

const NOW = new Date('2026-09-02T12:00:00.000Z');

let dir: string;

async function cli(...argv: string[]) {
  const stdout = new Capture();
  const stderr = new Capture();
  const exitCode = await run({ argv, stdout, stderr, now: () => NOW });
  return { exitCode, stdout: stdout.text, stderr: stderr.text };
}

beforeEach(async () => {
  dir = await mkdtemp(join(tmpdir(), 'bravera-db-'));
  vi.stubEnv('BRAVERA_DB_URL', `file:${join(dir, 'bravera.db')}`);
});

afterEach(async () => {
  vi.unstubAllEnvs();
  await rm(dir, { recursive: true, force: true });
});

describe('bravera db migrate', () => {
  it('cria o banco e aplica as migrations', async () => {
    const { exitCode, stdout } = await cli('db', 'migrate');

    expect(exitCode).toBe(EXIT_CODE.OK);
    expect(stdout).toContain('aplicada(s)');
    await expect(access(join(dir, 'bravera.db'))).resolves.toBeUndefined();
  });

  it('cria o diretório do arquivo quando ele não existe', async () => {
    // O libsql não cria diretório sozinho; falharia com ENOENT.
    vi.stubEnv('BRAVERA_DB_URL', `file:${join(dir, 'fundo', 'db.sqlite')}`);

    const { exitCode } = await cli('db', 'migrate');

    expect(exitCode).toBe(EXIT_CODE.OK);
  });

  it('é idempotente', async () => {
    await cli('db', 'migrate');
    const { exitCode, stdout } = await cli('db', 'migrate');

    expect(exitCode).toBe(EXIT_CODE.OK);
    expect(stdout).toContain('nenhuma pendente');
  });

  it('--json reporta o resultado estruturado', async () => {
    const { stdout } = await cli('db', 'migrate', '--json');
    const report = JSON.parse(stdout) as { applied: number; initialisedAt: string };

    expect(report.applied).toBeGreaterThan(0);
    expect(report.initialisedAt).toBe(NOW.toISOString());
  });
});

describe('bravera db status', () => {
  it('reporta pragmas, migrations e metadados', async () => {
    await cli('db', 'migrate');

    const { exitCode, stdout } = await cli('db', 'status', '--json');
    const report = JSON.parse(stdout) as {
      pragmas: { journalMode: string; foreignKeys: boolean };
      migrations: number;
      metadata: Record<string, string>;
    };

    expect(exitCode).toBe(EXIT_CODE.OK);
    expect(report.pragmas.journalMode).toBe('wal');
    expect(report.pragmas.foreignKeys).toBe(true);
    expect(report.migrations).toBeGreaterThan(0);
    expect(report.metadata['schema_initialised_at']).toBe(NOW.toISOString());
  });
});

describe('bravera db reset', () => {
  it('sem --force não apaga nada e sai com erro', async () => {
    await cli('db', 'migrate');
    const file = join(dir, 'bravera.db');

    const { exitCode, stderr } = await cli('db', 'reset');

    expect(exitCode).toBe(EXIT_CODE.ERROR);
    expect(stderr).toContain('irreversível');
    expect(stderr).toContain('--force');
    // O ponto do teste: o banco continua lá.
    await expect(access(file)).resolves.toBeUndefined();
  });

  it('sugere o backup antes de destruir', async () => {
    await cli('db', 'migrate');
    const { stderr } = await cli('db', 'reset');

    expect(stderr).toContain('bravera db backup');
  });

  it('com --force apaga o banco e remigra do zero', async () => {
    await cli('db', 'migrate');

    // Uma tabela extra faz as vezes de "dado que existia antes".
    const { openDatabase } = await import('@br-a-vera/core/shared/infra/db/drizzle/client');
    const before = await openDatabase({ url: `file:${join(dir, 'bravera.db')}` });
    await before.client.execute('CREATE TABLE sobrevivente (id INTEGER)');
    await before.close();

    const { exitCode, stdout } = await cli('db', 'reset', '--force');
    expect(exitCode).toBe(EXIT_CODE.OK);
    expect(stdout).toContain('aplicada(s)');

    const after = await openDatabase({ url: `file:${join(dir, 'bravera.db')}` });
    const survivors = await after.client.execute(
      "SELECT name FROM sqlite_master WHERE type = 'table' AND name = 'sobrevivente'",
    );
    await after.close();

    expect(survivors.rows).toHaveLength(0);
  });

  it('remove também os arquivos -wal e -shm', async () => {
    // Deixar o WAL para trás faria o libsql reaplicar, na próxima abertura,
    // páginas do banco que acabou de ser apagado.
    await cli('db', 'migrate');
    await writeFile(join(dir, 'bravera.db-wal'), '');
    await writeFile(join(dir, 'bravera.db-shm'), '');

    const { removed } = JSON.parse(
      (await cli('db', 'reset', '--force', '--json')).stdout,
    ) as { removed: string[] };

    // A asserção é sobre o que foi removido, não sobre o que sobrou: a
    // remigração reabre em WAL e cria `-wal`/`-shm` novos logo em seguida.
    expect(removed.map((file) => file.replace(`${dir}/`, '')).sort()).toEqual([
      'bravera.db',
      'bravera.db-shm',
      'bravera.db-wal',
    ]);
  });

  it('funciona quando o banco ainda não existe', async () => {
    const { exitCode, stdout } = await cli('db', 'reset', '--force');

    expect(exitCode).toBe(EXIT_CODE.OK);
    expect(stdout).toContain('nada existia');
  });

  it('recusa resetar banco em memória, com sugestão', async () => {
    vi.stubEnv('BRAVERA_DB_URL', ':memory:');

    const { exitCode, stderr } = await cli('db', 'reset', '--force');

    expect(exitCode).toBe(EXIT_CODE.ERROR);
    expect(stderr).toContain('BRAVERA_DB_URL');
  });
});

describe('bravera db backup', () => {
  it('gera a cópia no destino pedido', async () => {
    await cli('db', 'migrate');
    const destination = join(dir, 'backups', 'copia.db');

    const { exitCode } = await cli('db', 'backup', '--out', destination);

    expect(exitCode).toBe(EXIT_CODE.OK);
    await expect(access(destination)).resolves.toBeUndefined();
  });

  it('recusa copiar banco em memória, com sugestão', async () => {
    vi.stubEnv('BRAVERA_DB_URL', ':memory:');

    const { exitCode, stderr } = await cli(
      'db',
      'backup',
      '--out',
      join(dir, 'x.db'),
    );

    expect(exitCode).toBe(EXIT_CODE.ERROR);
    expect(stderr).toContain('BRAVERA_DB_URL');
  });
});
