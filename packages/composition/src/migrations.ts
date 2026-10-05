import { readFile } from 'node:fs/promises';
import { join } from 'node:path';

import { findRepositoryRoot } from './database';

/** Onde o drizzle-kit gera as migrations, a partir da raiz do repositório. */
export const MIGRATIONS_PATH = 'packages/core/migrations';

/**
 * Diretório das migrations, absoluto.
 *
 * Mesma razão de `resolveDatabaseUrl`: o `bravera` roda de onde o usuário
 * estiver e o `next dev` roda de `apps/web`, então caminho relativo ao cwd
 * apontaria para lugares diferentes. E, ao contrário de `import.meta.url`, uma
 * subida de diretórios em runtime é invisível para o bundler do Next — que
 * resolvia aquele `new URL` em tempo de build e quebrava o build inteiro.
 *
 * Lança quando não encontra a raiz, em vez de devolver um caminho provável: o
 * banco pode ser criado se não existir, migration não. Um diretório errado aqui
 * viraria "0 migrations aplicadas" em silêncio — um banco vazio que parece são.
 */
export function resolveMigrationsFolder(cwd: string = process.cwd()): string {
  const root = findRepositoryRoot(cwd);

  if (root === null) {
    throw new Error(
      `Não encontrei a raiz do repositório a partir de ${cwd}: sem ela não há como ` +
        `localizar ${MIGRATIONS_PATH}.`,
    );
  }

  return join(root, MIGRATIONS_PATH);
}

/**
 * Quantas migrations existem em disco, segundo o journal do drizzle.
 *
 * **É o journal e não a contagem de `.sql`**, porque é o journal que o migrador
 * lê: um arquivo `0020_x.sql` sem entrada correspondente nunca é aplicado, e
 * contá-lo aqui faria o diagnóstico prometer uma migration que não vai rodar.
 *
 * Devolve `null` quando o journal não pode ser lido. `null` é *"não sei"*, e
 * quem chama reporta o que sabe em vez de afirmar que o banco está em dia.
 */
export async function countMigrationsOnDisk(
  folder: string = resolveMigrationsFolder(),
): Promise<number | null> {
  try {
    const journal = JSON.parse(
      await readFile(join(folder, 'meta', '_journal.json'), 'utf8'),
    ) as { entries?: unknown[] };

    return Array.isArray(journal.entries) ? journal.entries.length : null;
  } catch {
    return null;
  }
}
