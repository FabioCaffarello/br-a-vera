import { migrate } from 'drizzle-orm/libsql/migrator';

import type { Database } from './client';
import { APP_METADATA_KEYS, appMetadata } from './schema';
import { countAppliedMigrations } from './schema-state';

export interface MigrationResult {
  applied: number;
  initialisedAt: string;
}

export interface RunMigrationsOptions {
  readonly now: Date;
  readonly appVersion: string;
  /**
   * Diretório das migrations geradas pelo drizzle-kit.
   *
   * Entra por parâmetro, e não é resolvido aqui, pelo mesmo motivo que a URL do
   * banco entra pronta: onde os arquivos estão no disco é conhecimento do
   * composition root — `resolveMigrationsFolder()`, em
   * `packages/composition/src/migrations.ts`.
   *
   * Aqui havia um `new URL('../../../../../migrations', import.meta.url)`. O
   * bundler do Next resolve isso em tempo de build e falhava o build inteiro
   * assim que o `instrumentation.ts` passou a migrar no boot.
   *
   * Um diretório único, e não um por contexto: o drizzle-kit mantém um journal
   * linear, e o SQLite tem um único escritor. Os *schemas* ficam colocados com
   * seus contextos; a ordem de aplicação é global porque o banco é global.
   */
  readonly migrationsFolder: string;
}

/**
 * Aplica as migrations pendentes e registra a inicialização do schema.
 *
 * `now` entra por parâmetro em vez de vir de `Date.now()`: o mesmo princípio
 * dos motores — nada aqui decide sozinho que horas são.
 */
export async function runMigrations(
  database: Database,
  options: RunMigrationsOptions,
): Promise<MigrationResult> {
  const before = await countAppliedMigrations(database);

  await migrate(database.db, { migrationsFolder: options.migrationsFolder });

  const after = await countAppliedMigrations(database);
  const initialisedAt = options.now.toISOString();

  // `onConflictDoNothing`: a primeira aplicação é a que fica registrada.
  await database.db
    .insert(appMetadata)
    .values([
      {
        key: APP_METADATA_KEYS.SCHEMA_INITIALISED_AT,
        value: initialisedAt,
        updatedAt: initialisedAt,
      },
      {
        key: APP_METADATA_KEYS.SCHEMA_INITIALISED_BY,
        value: options.appVersion,
        updatedAt: initialisedAt,
      },
    ])
    .onConflictDoNothing();

  return { applied: after - before, initialisedAt };
}
