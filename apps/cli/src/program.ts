import type { FetchLike } from '@br-a-vera/collectors/http/client';
import type { DiagnosticCheck } from '@br-a-vera/composition';
import { Command } from 'commander';

import { dbCommand } from './commands/db';
import { doctorCommand } from './commands/doctor';
import type { Reporter, WritableLike } from './output';
import { CLI_NAME, CLI_VERSION } from './version';

export { CLI_NAME, CLI_VERSION };

export interface ProgramDeps {
  readonly reporter: Reporter;
  readonly checks: readonly DiagnosticCheck[];
  /**
   * Os mesmos streams que alimentam o reporter.
   *
   * O commander escreve help, versão e erros de uso por conta própria, sem
   * passar pelo reporter. Sem redirecionar isso, ele iria direto no
   * `process.stdout` — inclusive durante os testes.
   */
  readonly stdout: WritableLike;
  readonly stderr: WritableLike;
  /** Injetado para manter os comandos determinísticos e testáveis. */
  readonly now: () => Date;
  /** `fetch` da camada de coleta. Injetável: nenhum teste toca a rede. */
  readonly fetchImpl?: FetchLike;
}

export function buildProgram(deps: ProgramDeps): Command {
  const program = new Command(CLI_NAME)
    .description(
      'Análise e diligência política: coleta, normalização e análise. Determinístico, sem IA.',
    )
    .version(CLI_VERSION, '-v, --version')
    // Declarado para aparecer no --help. Quem lê de fato é `run`, antes de
    // construir o reporter — o modo de saída precisa existir antes do parse.
    .option('--json', 'Saída em JSON no stdout; texto humano vai para stderr')
    // Sem isso, commander chama process.exit() e leva os testes junto.
    .exitOverride()
    .configureHelp({ showGlobalOptions: true })
    .configureOutput({
      writeOut: (str) => deps.stdout.write(str),
      writeErr: (str) => deps.stderr.write(str),
    });

  for (const subcommand of [
    doctorCommand(deps),
    dbCommand(deps),
  ]) {
    subcommand.copyInheritedSettings(program);
    program.addCommand(subcommand);
  }

  return program;
}
