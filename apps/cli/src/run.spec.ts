import { pendingCheck, type DiagnosticCheck } from '@br-a-vera/composition';
import { describe, expect, it } from 'vitest';

import { EXIT_CODE } from './exit-codes';
import { run } from './run';

/**
 * As checagens reais tocam o sistema de arquivos; a saída do comando precisa
 * ser testável sem depender do estado da máquina. `databaseCheck` tem teste
 * próprio, em `database-check.int-spec.ts`.
 */
const CHECKS: readonly DiagnosticCheck[] = [
  { id: 'runtime', title: 'Runtime', run: () => ({ status: 'OK', detail: 'Node vX' }) },
  {
    id: 'workspaces',
    title: 'Workspaces',
    run: () => ({ status: 'OK', detail: '2 pacotes: @br-a-vera/core, @br-a-vera/collectors' }),
  },
  pendingCheck({
    id: 'collectors',
    title: 'Coletores',
    plannedIn: 'roadmap',
    detail: 'Registry de coletores ainda não existe',
  }),
];

class Capture {
  chunks: string[] = [];
  write(chunk: string): boolean {
    this.chunks.push(chunk);
    return true;
  }
  get text(): string {
    return this.chunks.join('');
  }
}

async function cli(...argv: string[]) {
  const stdout = new Capture();
  const stderr = new Capture();
  const exitCode = await run({ argv, stdout, stderr, checks: CHECKS });
  return { exitCode, stdout: stdout.text, stderr: stderr.text };
}

describe('bravera doctor', () => {
  it('sai com 0 quando nada falha', async () => {
    const { exitCode } = await cli('doctor');
    expect(exitCode).toBe(EXIT_CODE.OK);
  });

  it('reporta runtime e workspaces como OK', async () => {
    const { stdout } = await cli('doctor');
    expect(stdout).toContain('✓  Runtime');
    expect(stdout).toContain('✓  Workspaces');
    expect(stdout).toContain('@br-a-vera/core');
  });

  it('mostra os subsistemas pendentes com o PR que os constrói', async () => {
    const { stdout } = await cli('doctor');
    expect(stdout).toContain('·  Coletores');
    expect(stdout).toContain('(roadmap)');
  });
});

describe('modo --json', () => {
  it('imprime no stdout um documento JSON e nada mais', async () => {
    const { stdout } = await cli('doctor', '--json');
    // Se qualquer texto humano vazar para o stdout, isso quebra — que é o ponto:
    // a saída precisa ser canalizável para `jq` sem filtro.
    const report = JSON.parse(stdout) as {
      status: string;
      checks: { id: string; status: string }[];
      summary: Record<string, number>;
    };

    expect(report.status).toBe('OK');
    expect(report.checks.map((check) => check.id)).toEqual([
      'runtime',
      'workspaces',
      'collectors',
    ]);
    expect(report.summary).toEqual({ ok: 2, warn: 0, fail: 0, pending: 1 });
  });

  it('não escreve texto humano no stdout', async () => {
    const { stdout } = await cli('doctor', '--json');
    expect(stdout).not.toContain('bravera doctor');
  });
});

describe('erros', () => {
  it('sai com 1 em comando desconhecido', async () => {
    const { exitCode, stderr } = await cli('inexistente');
    expect(exitCode).toBe(EXIT_CODE.ERROR);
    expect(stderr).toContain("unknown command 'inexistente'");
  });

  it('sai com 0 em --help', async () => {
    const { exitCode, stdout } = await cli('--help');
    expect(exitCode).toBe(EXIT_CODE.OK);
    expect(stdout).toContain('doctor');
  });

  it('sai com 0 em --version', async () => {
    const { exitCode, stdout } = await cli('--version');
    expect(exitCode).toBe(EXIT_CODE.OK);
    expect(stdout).toContain('0.0.0');
  });
});

describe('isolamento de saída', () => {
  /**
   * O commander escreve help, versão e erros de uso por conta própria, sem
   * passar pelo reporter. Se isso não estiver redirecionado, vaza para o
   * terminal durante os testes — e `run()` deixa de ser testável de verdade.
   *
   * Os casos de `--help`, `--version` e comando desconhecido já são cobertos
   * acima pelas asserções de conteúdo; o que falta é o subcomando, que só
   * herda a configuração de saída via `copyInheritedSettings`.
   */
  it('subcomando também escreve nos streams injetados', async () => {
    const { stdout } = await cli('doctor', '--help');
    expect(stdout).toContain('Verifica o ambiente');
  });
});
