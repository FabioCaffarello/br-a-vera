/**
 * A regra de ponto flutuante, num lugar só.
 *
 * ⚠️ **Ela mora aqui, e não dentro do `eslint.config.mjs`, para que a prova
 * exercite a regra de verdade.** Um `tools/lint/verify-rules.mjs` que
 * reescrevesse os seletores provaria que *a cópia dele* funciona — e passaria
 * verde no dia em que alguém ajustasse o original. É a mesma razão que faz o
 * `tools/arch/verify-rules.mjs` importar o `.dependency-cruiser.cjs` em vez de
 * redeclarar as regras.
 *
 * O contexto e o porquê de cada seletor estão no `eslint.config.mjs`, onde a
 * regra é aplicada.
 */
export const FLOAT_EM_NUMERO_FINANCEIRO = [
  {
    selector:
      'BinaryExpression[operator=/^[-+*/%]$|^\\*\\*$/] > CallExpression[callee.name=/^(Number|parseFloat)$/]',
    message:
      'Aritmética sobre Number()/parseFloat() produz número financeiro em ponto flutuante. ' +
      'Use Decimal — ADR-0006. Se o valor é contagem ou inteiro de ambiente, converta fora da conta.',
  },
  {
    selector:
      'MemberExpression[property.name=/^(toFixed|toLocaleString|toPrecision)$/] > CallExpression[callee.name=/^(Number|parseFloat)$/]',
    message:
      'Arredondar um decimal via ponto flutuante muda a casa: (3.9*0.35).toFixed(2) dá 1.36, ' +
      'e a convenção deste repositório (ROUND_HALF_UP) dá 1.37. ' +
      'Use @br-a-vera/composition/format/decimal.',
  },
];

/** Onde a regra vale. A fixture da prova fica de fora — ela existe para violar. */
export const FLOAT_RULE_FILES = [
  'packages/core/src/**/*.ts',
  'packages/composition/src/**/*.ts',
  'apps/cli/src/**/*.ts',
  'apps/web/src/lib/**/*.ts',
];

export const FLOAT_RULE_IGNORES = [
  '**/*.spec.ts',
  '**/*.int-spec.ts',
  '**/*.contract-spec.ts',
];
