import { readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';

import { openDatabase, type Database } from '@br-a-vera/core/shared/infra/db/drizzle/client';

/** Caminho do banco a partir da raiz do repositório. `data/` é gitignored. */
export const DEFAULT_DATABASE_PATH = 'data/bravera.db';

export const DATABASE_URL_ENV = 'BRAVERA_DB_URL';

/**
 * Raiz do repositório: o diretório do `package.json` que declara os workspaces.
 *
 * Existe porque as duas bordas rodam de diretórios diferentes — o `bravera`
 * roda de onde o usuário estiver, e o `next dev` roda de `apps/web`. Um caminho
 * relativo ao cwd fazia cada uma abrir um banco diferente e relatar um estado
 * diferente do mesmo ambiente: o `doctor` dizia `1 migration(s)` e a `/health`
 * dizia que o banco não existia.
 *
 * Sobe pelos diretórios em vez de resolver por `import.meta.url` de propósito:
 * o bundler do Next converte `new URL(..., import.meta.url)` em referência de
 * asset em build time, e o caminho resolvido deixaria de ser o do disco.
 */
export function findRepositoryRoot(from: string = process.cwd()): string | null {
  let current = resolve(from);

  for (;;) {
    try {
      const manifest = JSON.parse(readFileSync(join(current, 'package.json'), 'utf8')) as {
        workspaces?: unknown;
      };

      if (manifest.workspaces !== undefined) return current;
    } catch {
      // Sem package.json legível aqui — segue subindo.
    }

    const parent = dirname(current);
    if (parent === current) return null;
    current = parent;
  }
}

/**
 * Resolve onde o banco vive.
 *
 * A leitura de ambiente acontece aqui, no composition root, e não no domínio:
 * `packages/core` recebe a URL pronta e não sabe que existe `process.env`.
 *
 * `BRAVERA_DB_URL` é respeitada como veio — quem a define escolheu o
 * caminho. Sem ela, o padrão é absoluto, ancorado na raiz do repositório.
 */
export function resolveDatabaseUrl(
  env: NodeJS.ProcessEnv = process.env,
  cwd: string = process.cwd(),
): string {
  const configured = env[DATABASE_URL_ENV]?.trim();
  if (configured !== undefined && configured.length > 0) return configured;

  const root = findRepositoryRoot(cwd);

  // Fora de um repositório — instalado como pacote, por exemplo — resta o cwd.
  return `file:${root === null ? resolve(cwd, DEFAULT_DATABASE_PATH) : join(root, DEFAULT_DATABASE_PATH)}`;
}

/** Caminho no sistema de arquivos, ou `null` quando o banco é em memória. */
export function databaseFilePath(url: string): string | null {
  if (!url.startsWith('file:') || url.startsWith('file::memory:')) return null;
  return url.slice('file:'.length);
}

export async function openAppDatabase(
  env: NodeJS.ProcessEnv = process.env,
): Promise<Database> {
  return openDatabase({ url: resolveDatabaseUrl(env) });
}
