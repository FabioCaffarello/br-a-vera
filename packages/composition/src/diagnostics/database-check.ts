import { access } from 'node:fs/promises';
import { resolve } from 'node:path';

import { readPragmas } from '@br-a-vera/core/shared/infra/db/drizzle/client';
import { countAppliedMigrations } from '@br-a-vera/core/shared/infra/db/drizzle/schema-state';

import { databaseFilePath, openAppDatabase, resolveDatabaseUrl } from '../database';
import { countMigrationsOnDisk } from '../migrations';

import type { DiagnosticCheck } from './check';

async function exists(path: string): Promise<boolean> {
  try {
    await access(path);
    return true;
  } catch {
    return false;
  }
}

/**
 * Estado do banco local.
 *
 * Não abre o banco quando o arquivo não existe: o libsql criaria o arquivo em
 * silêncio, e um diagnóstico não pode ter efeito colateral. Nesse caso reporta
 * `WARN` com o comando que resolve.
 *
 * `migrationsFolder` é injetável para teste; por padrão, o do repositório.
 */
export function databaseCheck(
  env: NodeJS.ProcessEnv = process.env,
  options: { migrationsFolder?: string } = {},
): DiagnosticCheck {
  return {
    id: 'database',
    title: 'Banco de dados',
    run: async () => {
      const url = resolveDatabaseUrl(env);
      const path = databaseFilePath(url);

      if (path !== null && !(await exists(resolve(path)))) {
        return {
          status: 'WARN',
          detail: `Ainda não existe em ${url} — rode \`bravera db migrate\``,
        };
      }

      // A abertura entra no try: um arquivo corrompido falha já nos pragmas, e
      // uma ferramenta de diagnóstico não pode quebrar justamente no caso que
      // existe para detectar.
      let database: Awaited<ReturnType<typeof openAppDatabase>> | null = null;

      try {
        database = await openAppDatabase(env);

        const [pragmas, migrations, onDisk] = await Promise.all([
          readPragmas(database.client),
          countAppliedMigrations(database),
          countMigrationsOnDisk(options.migrationsFolder),
        ]);

        if (migrations === 0) {
          return {
            status: 'WARN',
            detail: `Sem migrations aplicadas — rode \`bravera db migrate\``,
          };
        }

        if (!pragmas.foreignKeys) {
          return {
            status: 'FAIL',
            detail: 'foreign_keys desligado: invariantes de integridade não valem',
          };
        }

        /*
         * ⚠️ **Contar as aplicadas não diz se o banco está em dia.** Uma
         * checagem que só reprovasse `0` deixaria verde um banco quatro
         * migrations atrás do código — e o primeiro comando a tocar uma tabela
         * nova daria `no such table` logo depois de o diagnóstico aprovar o
         * ambiente. Aconteceu no projeto de origem.
         */
        if (onDisk !== null && migrations < onDisk) {
          return {
            status: 'WARN',
            detail:
              `${migrations} de ${onDisk} migration(s) aplicadas — ` +
              `${onDisk - migrations} pendente(s). Rode \`bravera db migrate\``,
          };
        }

        return {
          status: 'OK',
          detail: `${migrations} migration(s), journal ${pragmas.journalMode}, foreign_keys on`,
        };
      } catch (error) {
        return {
          status: 'FAIL',
          detail: error instanceof Error ? error.message : String(error),
        };
      } finally {
        await database?.close();
      }
    },
  };
}
