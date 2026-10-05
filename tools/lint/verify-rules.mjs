#!/usr/bin/env node
/**
 * Prova que a regra de ponto flutuante pega o que promete.
 *
 * Mesmo padrão — e mesma razão — do `tools/arch/verify-rules.mjs`: uma regra vale
 * o que vale a prova de que ela morde. Um `no-restricted-syntax` é um **seletor
 * de AST**, e o modo de falha dele é silencioso: um ajuste no seletor pode
 * deixar de casar e o `npm run lint` continua verde, porque não há mais nada a
 * acusar. No projeto de origem, foi assim que quatro regras de fronteira
 * ficaram inertes sem que ninguém notasse.
 *
 * Aqui a diferença importa mais do que parece, porque o seletor **precisou** de
 * dois ajustes para separar o defeito real (`Number(x) * 100`) do uso legítimo
 * (`Number(total) === 0`, contagem vinda do SQL). Sem esta prova, o segundo
 * ajuste poderia ter desligado o primeiro sem que nada mudasse de cor.
 *
 * Cruza `tools/lint/fixtures/`, e exige as duas direções:
 *
 * ```
 * PEGA    as cinco formas que produzem valor monetário em float
 * PASSA   as três que convertem contagem, inteiro de ambiente ou membro
 * ```
 */
import { fileURLToPath } from 'node:url';

import { ESLint } from 'eslint';
import tsParser from '@typescript-eslint/parser';

import { FLOAT_EM_NUMERO_FINANCEIRO } from './float-financeiro.rule.mjs';

const FIXTURE = fileURLToPath(new URL('./fixtures/float-em-numero-financeiro.ts', import.meta.url));

const RULE = 'no-restricted-syntax';

/** Função → a regra precisa acusar dentro dela? */
const EXPECTED = [
  { fn: 'fracaoParaPercentual', flagged: true, why: 'Number(x) * 100 — fração vira percentual em float' },
  { fn: 'dinheiro', flagged: true, why: 'Number(x).toFixed(2) — arredondamento binário na apresentação' },
  { fn: 'ordenaPorValor', flagged: true, why: 'Number(a) - Number(b) num comparador' },
  { fn: 'comParseFloat', flagged: true, why: 'parseFloat é o mesmo problema com outro nome' },
  { fn: 'comLocale', flagged: true, why: 'toLocaleString acrescenta dependência de ICU' },
  { fn: 'bancoVazio', flagged: false, why: 'comparar contagem do SQL não produz valor monetário' },
  { fn: 'timeout', flagged: false, why: 'inteiro de ambiente é o ofício do Number()' },
  { fn: 'ehInteiro', flagged: false, why: 'Number.isInteger é membro, e não a conversão' },
];

const source = await (await import('node:fs/promises')).readFile(FIXTURE, 'utf8');
const lines = source.split('\n');

/** A linha em que cada função começa, para atribuir cada acusação a uma delas. */
function rangeOf(fn) {
  const start = lines.findIndex((line) => line.includes(`export function ${fn}(`));

  if (start === -1) throw new Error(`a fixture não declara ${fn}`);

  const rest = lines.slice(start + 1).findIndex((line) => line.startsWith('export function '));

  return { start: start + 1, end: rest === -1 ? lines.length : start + 1 + rest };
}

/*
 * ⚠️ **Os seletores vêm do módulo compartilhado, e não são reescritos aqui.**
 * Uma prova com a própria cópia provaria que a cópia funciona, e ficaria verde no
 * dia em que alguém ajustasse o original — que é exatamente o risco desta regra,
 * porque o seletor precisou de dois ajustes para separar o defeito real do uso
 * legítimo.
 *
 * `overrideConfigFile: true` descarta o `eslint.config.mjs` — que ignora a
 * fixture de propósito — e aplica só a regra em prova.
 */
const eslint = new ESLint({
  cwd: fileURLToPath(new URL('../..', import.meta.url)),
  overrideConfigFile: true,
  overrideConfig: {
    files: ['**/*.ts'],
    languageOptions: { parser: tsParser },
    rules: { [RULE]: ['error', ...FLOAT_EM_NUMERO_FINANCEIRO] },
  },
});
const [result] = await eslint.lintFiles([FIXTURE]);

const flaggedLines = new Set(
  (result?.messages ?? []).filter((message) => message.ruleId === RULE).map((m) => m.line),
);

const failures = [];

for (const { fn, flagged, why } of EXPECTED) {
  const { start, end } = rangeOf(fn);
  const hit = [...flaggedLines].some((line) => line >= start && line <= end);

  if (hit !== flagged) {
    failures.push(
      flagged
        ? `  ✗ ${fn} — a regra DEIXOU PASSAR: ${why}`
        : `  ✗ ${fn} — a regra ACUSOU indevidamente: ${why}`,
    );
  }
}

/*
 * ⚠️ A fixture precisa ser alcançada pela configuração. Se alguém a excluir por
 * engano, todas as acusações somem e o laço acima passaria a reprovar — mas com
 * a mensagem errada. Esta checagem nomeia a causa real.
 */
if (flaggedLines.size === 0) {
  failures.push(
    '  ✗ a regra não acusou NADA na fixture — ela está fora do alcance da config, ' +
      'ou o seletor deixou de casar',
  );
}

if (failures.length > 0) {
  console.error('\nA regra de ponto flutuante não faz o que promete:\n');
  console.error(failures.join('\n'));
  console.error('');
  process.exit(1);
}

console.log(
  `\n  ${EXPECTED.filter((e) => e.flagged).length} formas pegas, ` +
    `${EXPECTED.filter((e) => !e.flagged).length} usos legítimos preservados.\n`,
);
