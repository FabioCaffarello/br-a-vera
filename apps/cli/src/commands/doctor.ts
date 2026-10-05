import {
  type DiagnosticCheck,
  type DiagnosticReport,
  runDiagnostics,
  STATUS_SYMBOL,
  summaryLine,
} from '@br-a-vera/composition';
import { Command } from 'commander';

import { CliError } from '../errors';
import { EXIT_CODE } from '../exit-codes';
import type { Reporter } from '../output';

const TITLE_WIDTH = 18;

export function renderHuman(report: DiagnosticReport, reporter: Reporter): void {
  reporter.line();
  reporter.line('bravera doctor');
  reporter.line();

  for (const check of report.checks) {
    const suffix = check.plannedIn === undefined ? '' : ` (${check.plannedIn})`;
    reporter.line(
      `  ${STATUS_SYMBOL[check.status]}  ${check.title.padEnd(TITLE_WIDTH)}${check.detail}${suffix}`,
    );
  }

  reporter.line();
  reporter.line(`  ${summaryLine(report.summary)}`);
  reporter.line();
}

/**
 * O diagnóstico do ambiente.
 *
 * As checagens são as mesmas da página `/health` — vêm de `defaultChecks()`, no
 * composition root. Um `FAIL` derruba o código de saída; `WARN` e `PENDING`, não.
 */
export function doctorCommand(deps: {
  reporter: Reporter;
  checks: readonly DiagnosticCheck[];
  now: () => Date;
}): Command {
  return new Command('doctor')
    .description('Verifica o ambiente: aplicação, runtime, workspaces, coleta e banco')
    .action(async () => {
      const report = await runDiagnostics(deps.checks);

      deps.reporter.emit(report);
      renderHuman(report, deps.reporter);

      if (report.status === 'FAIL') {
        const broken = report.checks
          .filter((check) => check.status === 'FAIL')
          .map((check) => `${check.title}: ${check.detail}`);

        throw new CliError('Ambiente com falhas.', {
          exitCode: EXIT_CODE.ERROR,
          details: broken,
        });
      }
    });
}
