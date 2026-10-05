import { access, mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { MIGRATIONS_PATH, resolveMigrationsFolder } from './migrations';

let root: string;
let workspace: string;

beforeEach(async () => {
  root = await mkdtemp(join(tmpdir(), 'bravera-mig-'));
  workspace = join(root, 'apps', 'web');
  await mkdir(workspace, { recursive: true });
  await writeFile(join(root, 'package.json'), JSON.stringify({ workspaces: ['apps/*'] }));
});

afterEach(async () => {
  await rm(root, { recursive: true, force: true });
});

describe('resolveMigrationsFolder', () => {
  it('aponta para o mesmo diretório da raiz e de dentro de um workspace', () => {
    // O `bravera` roda de onde o usuário estiver e o `next dev` roda de
    // `apps/web`. Com caminho relativo ao cwd, um dos dois migraria de um
    // diretório vazio — e "0 migrations aplicadas" parece sucesso.
    expect(resolveMigrationsFolder(workspace)).toBe(resolveMigrationsFolder(root));
    expect(resolveMigrationsFolder(root)).toBe(join(root, MIGRATIONS_PATH));
  });

  it('lança quando não acha a raiz, em vez de devolver um caminho provável', async () => {
    const orphan = await mkdtemp(join(tmpdir(), 'bravera-orfao-'));
    try {
      expect(() => resolveMigrationsFolder(orphan)).toThrow(MIGRATIONS_PATH);
    } finally {
      await rm(orphan, { recursive: true, force: true });
    }
  });

  it('o diretório que ele aponta neste repositório existe de verdade', async () => {
    // Fecha o buraco que os dois testes acima deixam: eles provam a aritmética
    // de caminho, não que `MIGRATIONS_PATH` ainda descreve o repositório.
    await expect(access(resolveMigrationsFolder())).resolves.toBeUndefined();
  });
});
