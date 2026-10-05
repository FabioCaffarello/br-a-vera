import { describe, expect, it } from 'vitest';

import { WORKSPACE_PACKAGES } from './packages';

/**
 * Não testa lógica de negócio — não há nenhuma ainda. Testa a fiação do monorepo:
 * se o `exports` de um pacote quebrar, ou se o symlink do workspace sumir, isso
 * aqui falha antes de qualquer outra coisa.
 */
describe('resolução entre workspaces', () => {
  it('enxerga core e collectors a partir do composition root', () => {
    expect(WORKSPACE_PACKAGES.map((pkg) => pkg.name)).toEqual([
      '@br-a-vera/core',
      '@br-a-vera/collectors',
    ]);
  });

  it('cada pacote declara o próprio papel', () => {
    for (const pkg of WORKSPACE_PACKAGES) {
      expect(pkg.role).not.toHaveLength(0);
    }
  });
});
