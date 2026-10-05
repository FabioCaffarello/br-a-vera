/**
 * `OK`      — verificado e saudável.
 * `WARN`    — funciona, mas há algo a olhar.
 * `FAIL`    — quebrado. Derruba o código de saída do `doctor`.
 * `PENDING` — o subsistema ainda não foi construído. Não é falha; é roadmap.
 */
export type CheckStatus = 'OK' | 'WARN' | 'FAIL' | 'PENDING';

export interface CheckResult {
  readonly status: CheckStatus;
  readonly detail: string;
  /** Em `PENDING`, onde no roadmap este subsistema é construído. */
  readonly plannedIn?: string;
}

export interface DiagnosticCheck {
  readonly id: string;
  readonly title: string;
  run(): Promise<CheckResult> | CheckResult;
}

export interface CheckReport extends CheckResult {
  readonly id: string;
  readonly title: string;
}

export interface DiagnosticReport {
  readonly status: CheckStatus;
  readonly checks: readonly CheckReport[];
  readonly summary: Readonly<Record<Lowercase<CheckStatus>, number>>;
}

/**
 * Uma checagem cujo subsistema ainda não existe.
 *
 * Existir desde já tem propósito: o `doctor` mostra o que falta e onde aquilo
 * chega, então o roadmap fica visível na própria ferramenta em vez de só no
 * documento.
 */
export function pendingCheck(input: {
  id: string;
  title: string;
  plannedIn: string;
  detail: string;
}): DiagnosticCheck {
  return {
    id: input.id,
    title: input.title,
    run: () => ({
      status: 'PENDING',
      detail: input.detail,
      plannedIn: input.plannedIn,
    }),
  };
}

/** Um `FAIL` contamina o todo; um `WARN` só se ninguém falhou. */
function worstStatus(statuses: readonly CheckStatus[]): CheckStatus {
  if (statuses.includes('FAIL')) return 'FAIL';
  if (statuses.includes('WARN')) return 'WARN';
  if (statuses.includes('OK')) return 'OK';
  return 'PENDING';
}

export async function runDiagnostics(
  checks: readonly DiagnosticCheck[],
): Promise<DiagnosticReport> {
  const reports: CheckReport[] = [];

  for (const check of checks) {
    // Sequencial de propósito: a saída precisa sair na ordem declarada, e
    // checagens futuras tocam o mesmo arquivo SQLite.
    const result = await check.run();
    reports.push({ id: check.id, title: check.title, ...result });
  }

  const summary = { ok: 0, warn: 0, fail: 0, pending: 0 };
  for (const report of reports) {
    summary[report.status.toLowerCase() as Lowercase<CheckStatus>] += 1;
  }

  return {
    status: worstStatus(reports.map((report) => report.status)),
    checks: reports,
    summary,
  };
}
