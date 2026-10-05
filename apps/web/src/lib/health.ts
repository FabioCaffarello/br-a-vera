import type { CheckStatus } from '@br-a-vera/composition';

/**
 * O que é específico da web num relatório de diagnóstico.
 *
 * Símbolo, rótulo e linha de resumo são compartilhados com o `bravera
 * doctor` e vêm de `@br-a-vera/composition` — ver `diagnostics/format.ts`.
 * Aqui ficam só a cor e o código HTTP, que não existem no terminal.
 */

/**
 * Cor de cada estado.
 *
 * Semântica, não literal: `status-fail`, não `red-600`. A mesma escala vai
 * servir aos indicadores de procedência e de frescor do dado, e cor de estado
 * não pode variar entre telas. Os tokens estão em `app/globals.css`.
 */
export const STATUS_CLASS: Readonly<Record<CheckStatus, string>> = {
  OK: 'text-status-ok border-status-ok/30 bg-status-ok/10',
  WARN: 'text-status-warn border-status-warn/30 bg-status-warn/10',
  FAIL: 'text-status-fail border-status-fail/30 bg-status-fail/10',
  PENDING: 'text-status-pending border-status-pending/30 bg-status-pending/10',
};

/**
 * Código HTTP de `GET /api/health`.
 *
 * Só `FAIL` derruba o endpoint — exatamente como só `FAIL` derruba o código de
 * saída do `doctor`. `WARN` é o estado normal de uma máquina onde o
 * `bravera db migrate` ainda não rodou, e `PENDING` é roadmap: nenhum dos
 * dois é indisponibilidade.
 */
export function httpStatusFor(status: CheckStatus): number {
  return status === 'FAIL' ? 503 : 200;
}
