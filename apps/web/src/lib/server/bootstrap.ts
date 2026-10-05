import 'server-only';

import { APP_VERSION, resolveMigrationsFolder, TOKENS } from '@br-a-vera/composition';
import { runMigrations } from '@br-a-vera/core/shared/infra/db/drizzle/migrator';

import { appContainer } from './container';

export interface BootstrapReport {
  readonly databaseUrl: string;
  readonly migrationsApplied: number;
  readonly appVersion: string;
}

/**
 * Boot da aplicação web: banco migrado e grafo de dependências resolvido antes
 * da primeira requisição.
 *
 * A ordem importa: container primeiro (ele é quem abre a conexão), depois
 * migrations sobre essa conexão, depois `validate()`.
 *
 * `validate()` resolve **todos** os providers registrados. É de propósito: um
 * token sem provider, ou um ciclo, vira erro de boot com o caminho — e não uma
 * requisição que falha em produção, três telas adiante, quando alguém enfim
 * pediu aquele use case.
 *
 * Não é idempotente por acaso: `getContainer()` guarda a promessa em
 * `globalThis`, e `runMigrations` aplica só o que falta. O Fast Refresh do Next
 * reavalia módulos a cada edição, e sem isso cada salvamento abriria uma
 * conexão libsql nova.
 */
export async function bootstrap(): Promise<BootstrapReport> {
  const container = await appContainer();
  const database = container.get(TOKENS.database);

  const { applied } = await runMigrations(database, {
    now: container.get(TOKENS.clock).now(),
    appVersion: APP_VERSION,
    migrationsFolder: resolveMigrationsFolder(),
  });

  container.validate();

  return {
    databaseUrl: database.url,
    migrationsApplied: applied,
    appVersion: APP_VERSION,
  };
}
