import type { CheckStatus, DiagnosticReport } from './check';

/**
 * Vocabulário de apresentação de um diagnóstico.
 *
 * Vive junto do relatório, e não em cada borda, porque `bravera doctor` e a
 * página `/health` relatam o mesmo ambiente: ler `✗ Banco de dados` no terminal
 * e outra coisa na tela seriam duas verdades sobre o mesmo fato.
 *
 * O que é específico de um meio fica no meio — a classe Tailwind de cada estado
 * mora em `apps/web`, o alinhamento em colunas mora no CLI. Aqui só o que
 * precisa ser idêntico nos dois.
 */

export const STATUS_SYMBOL: Readonly<Record<CheckStatus, string>> = {
  OK: '✓',
  WARN: '!',
  FAIL: '✗',
  PENDING: '·',
};

export const STATUS_LABEL: Readonly<Record<CheckStatus, string>> = {
  OK: 'ok',
  WARN: 'aviso',
  FAIL: 'falha',
  PENDING: 'pendente',
};

/** `3 ok · 1 avisos · 0 falhas · 2 pendentes` */
export function summaryLine(summary: DiagnosticReport['summary']): string {
  const { ok, warn, fail, pending } = summary;
  return `${ok} ok · ${warn} avisos · ${fail} falhas · ${pending} pendentes`;
}
