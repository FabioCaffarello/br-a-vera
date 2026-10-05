import { describe, expect, it } from 'vitest';

import type { CheckStatus } from './check';
import { STATUS_LABEL, STATUS_SYMBOL, summaryLine } from './format';

const ALL_STATUSES: readonly CheckStatus[] = ['OK', 'WARN', 'FAIL', 'PENDING'];

describe('vocabulário de estado', () => {
  it.each(ALL_STATUSES)('%s tem símbolo e rótulo', (status) => {
    expect(STATUS_SYMBOL[status]).toBeTruthy();
    expect(STATUS_LABEL[status]).toBeTruthy();
  });

  it('os símbolos são distinguíveis entre si', () => {
    expect(new Set(Object.values(STATUS_SYMBOL)).size).toBe(ALL_STATUSES.length);
  });
});

describe('summaryLine', () => {
  it('conta cada estado na ordem declarada', () => {
    expect(summaryLine({ ok: 3, warn: 1, fail: 0, pending: 2 })).toBe(
      '3 ok · 1 avisos · 0 falhas · 2 pendentes',
    );
  });
});
