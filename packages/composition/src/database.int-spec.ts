import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import {
  DATABASE_URL_ENV,
  DEFAULT_DATABASE_PATH,
  databaseFilePath,
  findRepositoryRoot,
  resolveDatabaseUrl,
} from './database';

/**
 * `int-spec` porque a resolução lê o disco de verdade: encontrar a raiz é
 * procurar um `package.json` subindo diretórios, e falsificar isso testaria o
 * dublê, não a regra.
 */

/** Um repositório falso: raiz com `workspaces` e um workspace dentro. */
let root: string;
let workspace: string;

beforeEach(async () => {
  // `realpath` implícito: no macOS o tmpdir é um symlink (/var → /private/var),
  // e a subida por `dirname` devolve o caminho real.
  root = await mkdtemp(join(tmpdir(), 'bravera-root-'));
  workspace = join(root, 'apps', 'web');

  await mkdir(workspace, { recursive: true });
  await writeFile(join(root, 'package.json'), JSON.stringify({ workspaces: ['apps/*'] }));
  // Um workspace tem package.json próprio, e ele não declara `workspaces` —
  // é exatamente o que distingue a raiz de qualquer diretório no caminho.
  await writeFile(join(workspace, 'package.json'), JSON.stringify({ name: '@br-a-vera/web' }));
});

afterEach(async () => {
  await rm(root, { recursive: true, force: true });
});

describe('findRepositoryRoot', () => {
  it('encontra a raiz a partir de um workspace', () => {
    expect(findRepositoryRoot(workspace)).toBe(root);
  });

  it('a própria raiz se reconhece', () => {
    expect(findRepositoryRoot(root)).toBe(root);
  });

  it('devolve null fora de um repositório', async () => {
    const orphan = await mkdtemp(join(tmpdir(), 'bravera-orphan-'));
    try {
      expect(findRepositoryRoot(orphan)).toBeNull();
    } finally {
      await rm(orphan, { recursive: true, force: true });
    }
  });
});

describe('resolveDatabaseUrl', () => {
  it('aponta para o mesmo banco a partir da raiz e de dentro de um workspace', () => {
    // A regra desta suíte. O `bravera doctor` roda de onde o usuário estiver
    // e o `next dev` roda de `apps/web`; com caminho relativo ao cwd, cada um
    // abria um banco diferente e relatava um estado diferente do mesmo
    // ambiente. Se este teste falhar, as duas bordas voltaram a divergir.
    const fromRoot = resolveDatabaseUrl({}, root);
    const fromWorkspace = resolveDatabaseUrl({}, workspace);

    expect(fromWorkspace).toBe(fromRoot);
    expect(databaseFilePath(fromRoot)).toBe(join(root, DEFAULT_DATABASE_PATH));
  });

  it('respeita BRAVERA_DB_URL como veio', () => {
    const url = resolveDatabaseUrl({ [DATABASE_URL_ENV]: 'file::memory:' }, workspace);

    expect(url).toBe('file::memory:');
    expect(databaseFilePath(url)).toBeNull();
  });

  it('ignora BRAVERA_DB_URL em branco', () => {
    expect(resolveDatabaseUrl({ [DATABASE_URL_ENV]: '   ' }, root)).toBe(
      `file:${join(root, DEFAULT_DATABASE_PATH)}`,
    );
  });
});
