import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

import type { Command } from 'commander';
import { describe, expect, it } from 'vitest';

import { buildProgram } from './program';

/**
 * Todo subcomando-folha registrado no CLI aparece no `CLAUDE.md`.
 *
 * ⚠️ **Isto não é higiene de documentação.** O `CLAUDE.md` é o que um agente lê
 * antes de agir neste repositório. Um comando que existe e não está lá é uma
 * capacidade que ninguém sabe que existe — e a alternativa que sobra para quem
 * precisa dela é inventar um caminho pior. No projeto de origem, um comando que
 * escrevia no banco passou semanas sem estar documentado.
 *
 * ### Por que a lista é derivada do `commander`, e não escrita aqui
 *
 * Uma segunda lista de comandos seria uma segunda verdade sobre a superfície
 * pública, e ela envelheceria em silêncio — que é exatamente o defeito que este
 * teste existe para pegar. A árvore é lida do programa real.
 */

const ROOT = fileURLToPath(new URL('../../..', import.meta.url));
const CLAUDE_MD = join(ROOT, 'CLAUDE.md');

/**
 * Comandos que existem e **não** devem ser documentados, com a razão.
 *
 * ⚠️ A exclusão exige razão escrita — uma lista de exceções sem motivo é a
 * porta pela qual o gate se esvazia.
 */
const NAO_DOCUMENTADOS: ReadonlyMap<string, string> = new Map([
  ['help', 'gerado pelo commander, não é superfície deste repositório'],
]);

describe('todo subcomando registrado aparece no CLAUDE.md', () => {
  const program = buildProgram({
    reporter: { json: false, line: () => {}, emit: () => {}, raw: () => {}, fail: () => {} },
    checks: [],
    stdout: { write: () => true },
    stderr: { write: () => true },
    now: () => new Date('2026-09-15T00:00:00.000Z'),
  });

  const folhas = [...leafCommands(program)].filter((path) => !NAO_DOCUMENTADOS.has(path));

  it('o CLI registra comandos — senão este teste não prova nada', () => {
    expect(folhas.length).toBeGreaterThan(0);
  });

  it('nenhum comando-folha está ausente do CLAUDE.md', () => {
    const claudeMd = readFileSync(CLAUDE_MD, 'utf8');

    const ausentes = folhas.filter((path) => !claudeMd.includes(`bravera ${path}`));

    expect(ausentes.sort()).toEqual([]);
  });
});

/**
 * Os caminhos-folha da árvore do commander: `db migrate`, `doctor`, …
 *
 * Um comando com subcomandos **não** é folha — `bravera db` sozinho
 * não faz nada, e documentá-lo não diria o que ele faz.
 */
function* leafCommands(command: Command, prefix: readonly string[] = []): Generator<string> {
  for (const sub of command.commands) {
    const path = [...prefix, sub.name()];

    if (sub.commands.length > 0) {
      yield* leafCommands(sub, path);
      continue;
    }

    yield path.join(' ');
  }
}
