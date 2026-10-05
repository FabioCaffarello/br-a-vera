import { access, mkdir, rm } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';

import {
  backupDatabase,
  readPragmas,
} from '@br-a-vera/core/shared/infra/db/drizzle/client';
import { runMigrations } from '@br-a-vera/core/shared/infra/db/drizzle/migrator';
import {
  countAppliedMigrations,
  readAppMetadata,
} from '@br-a-vera/core/shared/infra/db/drizzle/schema-state';
import {
  APP_VERSION,
  createContainer,
  databaseFilePath,
  resolveDatabaseUrl,
  resolveMigrationsFolder,
  TOKENS,
} from '@br-a-vera/composition';
import { Command } from 'commander';

import { CliError } from '../errors';
import type { Reporter } from '../output';

/**
 * Arquivos que compõem um banco SQLite em modo WAL.
 *
 * Apagar só o `.db` deixa `-wal` e `-shm` para trás, e o libsql os reaplica na
 * próxima abertura — o banco "resetado" voltaria com páginas do anterior.
 */
const DATABASE_FILE_SUFFIXES = ['', '-wal', '-shm'] as const;

async function exists(path: string): Promise<boolean> {
  try {
    await access(path);
    return true;
  } catch {
    return false;
  }
}

export interface DbCommandDeps {
  reporter: Reporter;
  now: () => Date;
}

/**
 * Abre o container, executa e descarta.
 *
 * O CLI é de vida curta: um container por comando é mais simples e mais seguro
 * que um singleton de processo, que só faz sentido no servidor web em dev.
 */
async function withContainer<T>(
  deps: DbCommandDeps,
  work: (container: Awaited<ReturnType<typeof createContainer>>) => Promise<T>,
): Promise<T> {
  const container = await createContainer({ clock: { now: deps.now } });
  try {
    return await work(container);
  } finally {
    await container.dispose();
  }
}

export function dbCommand(deps: DbCommandDeps): Command {
  const command = new Command('db').description('Ciclo de vida do banco local');

  command
    .command('migrate')
    .description('Aplica as migrations pendentes')
    .action(async () => {
      await withContainer(deps, async (container) => {
        const database = container.get(TOKENS.database);
        const result = await runMigrations(database, {
          now: container.get(TOKENS.clock).now(),
          appVersion: APP_VERSION,
          migrationsFolder: resolveMigrationsFolder(),
        });

        deps.reporter.emit({ url: database.url, ...result });
        deps.reporter.line();
        deps.reporter.line(`  banco       ${database.url}`);
        deps.reporter.line(
          `  migrations  ${result.applied === 0 ? 'nenhuma pendente' : `${result.applied} aplicada(s)`}`,
        );
        deps.reporter.line();
      });
    });

  command
    .command('status')
    .description('Pragmas, migrations aplicadas e metadados do banco')
    .action(async () => {
      await withContainer(deps, async (container) => {
        const database = container.get(TOKENS.database);
        const [pragmas, applied, metadata] = await Promise.all([
          readPragmas(database.client),
          countAppliedMigrations(database),
          readAppMetadata(database).catch(() => ({})),
        ]);

        deps.reporter.emit({ url: database.url, pragmas, migrations: applied, metadata });
        deps.reporter.line();
        deps.reporter.line(`  banco        ${database.url}`);
        deps.reporter.line(`  journal      ${pragmas.journalMode}`);
        deps.reporter.line(`  foreign_keys ${pragmas.foreignKeys ? 'on' : 'off'}`);
        deps.reporter.line(`  busy_timeout ${pragmas.busyTimeout}ms`);
        deps.reporter.line(`  migrations   ${applied}`);
        for (const [key, value] of Object.entries(metadata)) {
          deps.reporter.line(`  ${key.padEnd(12)} ${value}`);
        }
        deps.reporter.line();
      });
    });

  command
    .command('reset')
    .description('Apaga o banco local e reaplica as migrations. Destrutivo.')
    .option('--force', 'Confirma a destruição. Sem ele, nada é apagado.')
    .action(async (options: { force?: boolean }) => {
      const url = resolveDatabaseUrl();
      const path = databaseFilePath(url);

      if (path === null) {
        throw new CliError('Não há o que resetar: o banco está em memória.', {
          hint: 'Defina BRAVERA_DB_URL apontando para um arquivo.',
        });
      }

      const target = resolve(path);

      /*
       * Sem `--force` o comando não apaga nada e sai com erro.
       *
       * Não há confirmação interativa: o CLI é determinístico e roda em script
       * (ADR-0009). Uma pergunta no terminal travaria automação, e um `sim`
       * digitado por reflexo protege menos que uma flag que precisa ser escrita.
       */
      if (options.force !== true) {
        throw new CliError('`db reset` apaga o banco. É irreversível.', {
          details: [`Seria apagado: ${target}`],
          hint: 'Faça `bravera db backup --out <arquivo>` antes e repita com --force.',
        });
      }

      const removed: string[] = [];
      for (const suffix of DATABASE_FILE_SUFFIXES) {
        const file = `${target}${suffix}`;
        if (await exists(file)) {
          await rm(file, { force: true });
          removed.push(file);
        }
      }

      await withContainer(deps, async (container) => {
        const database = container.get(TOKENS.database);
        const result = await runMigrations(database, {
          now: container.get(TOKENS.clock).now(),
          appVersion: APP_VERSION,
          migrationsFolder: resolveMigrationsFolder(),
        });

        deps.reporter.emit({ url: database.url, removed, ...result });
        deps.reporter.line();
        deps.reporter.line(`  banco       ${database.url}`);
        deps.reporter.line(
          `  apagados    ${removed.length === 0 ? 'nada existia' : `${removed.length} arquivo(s)`}`,
        );
        deps.reporter.line(`  migrations  ${result.applied} aplicada(s)`);
        deps.reporter.line();
      });
    });

  command
    .command('backup')
    .description('Cópia consistente do banco, sem parar a aplicação')
    .requiredOption('--out <path>', 'Arquivo de destino')
    .action(async (options: { out: string }) => {
      const url = resolveDatabaseUrl();

      if (databaseFilePath(url) === null) {
        throw new CliError('Não há o que copiar: o banco está em memória.', {
          hint: `Defina BRAVERA_DB_URL apontando para um arquivo.`,
        });
      }

      const destination = resolve(options.out);
      await mkdir(dirname(destination), { recursive: true });

      await withContainer(deps, async (container) => {
        await backupDatabase(container.get(TOKENS.database).client, destination);
        deps.reporter.emit({ source: url, destination });
        deps.reporter.line();
        deps.reporter.line(`  cópia gerada em ${destination}`);
        deps.reporter.line();
      });
    });

  return command;
}
