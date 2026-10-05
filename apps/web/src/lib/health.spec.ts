import type { CheckStatus } from '@br-a-vera/composition';
import { describe, expect, it } from 'vitest';

import { httpStatusFor, STATUS_CLASS } from './health';

const ALL_STATUSES: readonly CheckStatus[] = ['OK', 'WARN', 'FAIL', 'PENDING'];

describe('httpStatusFor', () => {
  it('só derruba o endpoint em FAIL', () => {
    expect(httpStatusFor('FAIL')).toBe(503);
  });

  it.each(['OK', 'WARN', 'PENDING'] as const)('%s continua 200', (status) => {
    // Um ambiente sem `db migrate` (WARN) ou com subsistema de roadmap
    // (PENDING) está incompleto, não indisponível — igual ao código de saída
    // do `bravera doctor`.
    expect(httpStatusFor(status)).toBe(200);
  });
});

describe('STATUS_CLASS', () => {
  it.each(ALL_STATUSES)('%s usa o token semântico, não uma cor literal', (status) => {
    expect(STATUS_CLASS[status]).toContain('status-');
  });
});
