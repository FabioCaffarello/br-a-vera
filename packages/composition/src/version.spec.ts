import { readFileSync } from 'node:fs';

import { describe, expect, it } from 'vitest';

import { MIN_NODE_VERSION } from './diagnostics/checks';
import { APP_NAME, APP_VERSION } from './version';

/**
 * `APP_VERSION` é duplicado: existe aqui e em `version` no `package.json` da
 * raiz. Duplicação silenciosa vira mentira — este teste transforma divergência
 * em falha.
 */
const root = JSON.parse(readFileSync(new URL('../../../package.json', import.meta.url), 'utf8')) as {
  name?: string;
  version?: string;
  engines?: { node?: string };
};

describe('versão da aplicação', () => {
  it('bate com o package.json da raiz', () => {
    expect(root.version).toBe(APP_VERSION);
    expect(root.name).toBe(APP_NAME);
  });

  it('o mínimo de Node do doctor é o `engines.node` da raiz', () => {
    // O `doctor` reprova abaixo de `MIN_NODE_VERSION`, e o npm avisa abaixo de
    // `engines.node`. Dois mínimos diferentes dariam duas respostas para "este
    // Node serve?".
    expect(root.engines?.node).toBe(`>=${MIN_NODE_VERSION}`);
  });
});
