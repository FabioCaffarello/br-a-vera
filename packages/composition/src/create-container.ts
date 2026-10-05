import { mkdir } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';

import type { Database } from '@br-a-vera/core/shared/infra/db/drizzle/client';

import { Container } from './container/container';
import { databaseFilePath, openAppDatabase, resolveDatabaseUrl } from './database';
import { collectorsProviders } from './modules/collectors.providers';
import { sharedProviders } from './modules/shared.providers';
import { type Clock, systemClock } from './tokens';

export interface CreateContainerOptions {
  readonly env?: NodeJS.ProcessEnv;
  readonly clock?: Clock;
  /** Banco já aberto — os testes injetam um temporário. */
  readonly database?: Database;
}

/**
 * Monta o grafo de dependências da aplicação.
 *
 * Assíncrono porque abre a conexão do banco; a partir daí, toda resolução é
 * síncrona. `apps/cli` e `apps/web` chamam daqui — nenhum dos dois monta
 * dependência por conta própria.
 *
 * Um contexto novo entra com uma linha: `...<ctx>Providers()`.
 */
export async function createContainer(
  options: CreateContainerOptions = {},
): Promise<Container> {
  const env = options.env ?? process.env;
  const database = options.database ?? (await openManagedDatabase(env));

  return new Container().register(
    ...sharedProviders({ database, clock: options.clock ?? systemClock }),
    ...collectorsProviders({ env }),
  );
}

/** O libsql não cria o diretório do arquivo; falharia com ENOENT. */
async function openManagedDatabase(env: NodeJS.ProcessEnv): Promise<Database> {
  const url = resolveDatabaseUrl(env);
  const path = databaseFilePath(url);

  if (path !== null) {
    await mkdir(dirname(resolve(path)), { recursive: true });
  }

  return openAppDatabase(env);
}

/* -------------------------------------------------------------------------- */
/* Singleton por processo                                                      */
/* -------------------------------------------------------------------------- */

interface ContainerGlobal {
  __bravera_container?: Promise<Container>;
}

/**
 * Container único do processo, guardado em `globalThis`.
 *
 * O Fast Refresh do Next reavalia módulos a cada edição em dev. Sem este cache,
 * cada alteração abriria uma conexão libsql nova e vazaria descritores de
 * arquivo até o SQLite travar.
 *
 * A promessa é guardada — e não o container resolvido — para que duas chamadas
 * concorrentes durante o boot compartilhem a mesma inicialização.
 */
export function getContainer(options: CreateContainerOptions = {}): Promise<Container> {
  const store = globalThis as ContainerGlobal;
  store.__bravera_container ??= createContainer(options);
  return store.__bravera_container;
}

/** Descarta o container do processo. Usado no encerramento e entre testes. */
export async function disposeContainer(): Promise<void> {
  const store = globalThis as ContainerGlobal;
  const pending = store.__bravera_container;
  if (!pending) return;

  delete store.__bravera_container;
  await (await pending).dispose();
}
