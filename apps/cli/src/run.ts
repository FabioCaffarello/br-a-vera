import type { FetchLike } from '@br-a-vera/collectors/http/client';
import { defaultChecks, type DiagnosticCheck } from '@br-a-vera/composition';
import { CommanderError } from 'commander';

import { CliError, toExitCode } from './errors';
import { EXIT_CODE, type ExitCode } from './exit-codes';
import { createReporter, type WritableLike } from './output';
import { buildProgram } from './program';

export interface RunOptions {
  readonly argv: readonly string[];
  readonly stdout: WritableLike;
  readonly stderr: WritableLike;
  /** Relógio injetável: os testes fixam o tempo. */
  readonly now?: () => Date;
  /**
   * Checagens do `doctor`. Injetável porque as reais tocam o sistema de
   * arquivos, e a saída do comando precisa ser testável sem depender do
   * estado da máquina.
   */
  readonly checks?: readonly DiagnosticCheck[];
  /** `fetch` da camada de coleta. Injetável: nenhum teste toca a rede. */
  readonly fetchImpl?: FetchLike;
}

/**
 * Executa o CLI e devolve o código de saída.
 *
 * Não chama `process.exit`: quem decide encerrar o processo é `main.ts`. Assim
 * o fluxo inteiro — incluindo códigos de saída — roda em teste.
 */
export async function run(options: RunOptions): Promise<ExitCode> {
  const argv = [...options.argv];
  const json = argv.includes('--json');

  const reporter = createReporter({
    json,
    stdout: options.stdout,
    stderr: options.stderr,
  });

  const program = buildProgram({
    reporter,
    checks: options.checks ?? defaultChecks(),
    stdout: options.stdout,
    stderr: options.stderr,
    now: options.now ?? (() => new Date()),
    ...(options.fetchImpl === undefined ? {} : { fetchImpl: options.fetchImpl }),
  });

  try {
    await program.parseAsync(argv, { from: 'user' });
    return EXIT_CODE.OK;
  } catch (error) {
    // `--help` e `--version` chegam aqui por causa do exitOverride().
    if (error instanceof CommanderError) {
      return error.exitCode === 0 ? EXIT_CODE.OK : EXIT_CODE.ERROR;
    }

    reporter.fail(
      error instanceof CliError
        ? error
        : new CliError(error instanceof Error ? error.message : String(error)),
    );

    return toExitCode(error);
  }
}
