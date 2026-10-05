import { fileURLToPath } from 'node:url';

import { openDatabase, type Database } from '../db/drizzle/client';
import { runMigrations } from '../db/drizzle/migrator';

/**
 * Migrations vistas de dentro de `packages/core`.
 *
 * `import.meta.url` é aceitável **aqui** e não em `migrator.ts`: este módulo é
 * só de teste e nunca entra num bundle. Código de aplicação recebe o diretório
 * do composition root (`resolveMigrationsFolder`), porque o bundler do Next
 * resolve `new URL(..., import.meta.url)` em tempo de build.
 */
export const MIGRATIONS_FOLDER = fileURLToPath(new URL('../../../../migrations', import.meta.url));

export interface TestDatabase extends Database {
  /** Fecha o banco. Chamar em `afterEach`. */
  dispose(): Promise<void>;
}

/**
 * Banco isolado para teste de integração.
 *
 * Em memória por padrão — cada chamada abre um banco novo, sem estado
 * compartilhado entre testes. Para o que depende de arquivo (WAL, backup),
 * passe uma URL de arquivo temporário.
 */
export async function createTestDatabase(
  options: { url?: string; migrate?: boolean } = {},
): Promise<TestDatabase> {
  const database = await openDatabase({ url: options.url ?? ':memory:' });

  if (options.migrate !== false) {
    await runMigrations(database, {
      now: new Date('2026-01-01T00:00:00.000Z'),
      appVersion: 'test',
      migrationsFolder: MIGRATIONS_FOLDER,
    });
  }

  return {
    ...database,
    dispose: async () => {
      await database.close();
    },
  };
}
