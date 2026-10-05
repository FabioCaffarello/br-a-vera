import js from '@eslint/js';
import globals from 'globals';
import tseslint from 'typescript-eslint';

import {
  FLOAT_EM_NUMERO_FINANCEIRO,
  FLOAT_RULE_FILES,
  FLOAT_RULE_IGNORES,
} from './tools/lint/float-financeiro.rule.mjs';

/**
 * As regras de **fronteira** vivem em `.dependency-cruiser.cjs`, não aqui.
 *
 * O `eslint-plugin-boundaries` cobriria parte delas, mas duas ferramentas
 * enforçando a mesma regra podem discordar, e o dependency-cruiser expressa
 * melhor o que precisamos (backreference entre contextos, tipos de dependência,
 * quarentena). O ESLint fica com o que é dele: higiene de código e as regras
 * específicas deste domínio.
 */
export default tseslint.config(
  {
    ignores: [
      'data/**',
      '**/dist/**',
      '**/.next/**',
      '**/coverage/**',
      'packages/core/migrations/**',
      'tools/arch/fixtures/**',
      /*
       * A árvore falsa da regra de ponto flutuante. Ela existe **para** violar, e
       * quem a cruza é `tools/lint/verify-rules.mjs`, que aplica a regra por
       * conta própria — mesma mecânica do `tools/arch/fixtures/`.
       */
      'tools/lint/fixtures/**',
    ],
  },

  js.configs.recommended,
  ...tseslint.configs.recommended,

  {
    languageOptions: { globals: { ...globals.node } },
    rules: {
      // O TypeScript já acusa identificador inexistente, e a regra do ESLint
      // erra em tipos e em globais de ambiente.
      'no-undef': 'off',
      '@typescript-eslint/consistent-type-imports': [
        'error',
        { prefer: 'type-imports', fixStyle: 'separate-type-imports' },
      ],
      '@typescript-eslint/no-unused-vars': [
        'error',
        { argsIgnorePattern: '^_', varsIgnorePattern: '^_' },
      ],
      '@typescript-eslint/no-non-null-assertion': 'off',
      eqeqeq: ['error', 'always', { null: 'ignore' }],
      'no-console': 'error',
    },
  },

  /**
   * Determinismo do domínio.
   *
   * Motores e agregados não podem consultar o relógio nem sortear: a mesma
   * entrada precisa produzir a mesma saída, sempre. Data de referência entra
   * por parâmetro (`asOf`, `now`) e vem do `Clock` injetado.
   *
   * Ver ADR-0006: `Provenance` exige `asOf`, e um `asOf` lido do relógio dentro
   * do domínio não é reproduzível.
   */
  {
    files: ['packages/core/src/**/domain/**/*.ts', 'packages/core/src/**/application/**/*.ts'],
    ignores: ['**/*.spec.ts', '**/*.int-spec.ts', '**/*.contract-spec.ts'],
    rules: {
      'no-restricted-syntax': [
        'error',
        {
          selector: 'NewExpression[callee.name="Date"][arguments.length=0]',
          message:
            'O domínio não consulta o relógio: receba a data por parâmetro (asOf/now). ' +
            'Um new Date() escondido torna a saída irreprodutível.',
        },
        {
          selector:
            'CallExpression[callee.object.name="Date"][callee.property.name="now"]',
          message: 'O domínio não consulta o relógio: receba a data por parâmetro.',
        },
        {
          selector:
            'CallExpression[callee.object.name="Math"][callee.property.name="random"]',
          message:
            'O domínio é determinístico: aleatoriedade impede reproduzir uma análise.',
        },
      ],
    },
  },

  /**
   * ⚠️ **Ponto flutuante não produz valor monetário — nem na apresentação.**
   *
   * Dinheiro existe aqui como em qualquer diligência — gasto público, doação de
   * campanha, patrimônio declarado —, e o
   * [ADR-0006](docs/adr/0006-provenance-obrigatoria.md) o põe sobre decimal. No
   * domínio, `Money`, `Percentage` e `Ratio` tornam o `number` impossível; na
   * camada que converte decimal em texto, a proibição só valeria por vigilância.
   *
   * O custo de confiar na vigilância é medível:
   *
   * ```
   * 3,9 × 0,35 = 1,365                             o exato
   * (3.9 * 0.35).toFixed(2)          → "1.36"      binário: o real é 1,36499…
   * Decimal(3.9).times(0.35).toFixed(2) → "1.37"   ROUND_HALF_UP, a convenção daqui
   * ```
   *
   * No projeto de origem, a mesma família de defeito apareceu três vezes — uma
   * fração multiplicada por 100, um produto de dois `Number()` e um `toFixed`
   * na apresentação, onde a proibição parecia não valer. Três vezes é padrão, e
   * padrão pede gate em vez de revisor atento.
   *
   * ### O que a regra proíbe, e por que exatamente isso
   *
   * O invariante é **produzir** um valor monetário, e não tocar em `Number`:
   *
   * ```
   * proibido   Number(x) * 100          aritmética: o float vira outro número
   * proibido   Number(x).toFixed(2)     arredondamento: o float decide a casa
   * permitido  Number(row.total) === 0  comparação de contagem vinda do SQL
   * permitido  Number(pid), Number(dias)  inteiro de ambiente, de CLI ou de linha
   * ```
   *
   * A distinção não é *"é dinheiro?"* — o ESLint não tem como saber. É *"o
   * resultado é um número que alguém vai ler ou ordenar?"*, e essa forma o AST
   * expressa: operador aritmético, ou arredondamento/formatação encadeados.
   *
   * `toLocaleString` entra na lista por um segundo motivo, e ele é determinismo:
   * ele depende dos dados de ICU do runtime, e a mesma saída pode sair
   * `1.234,56` numa máquina e `1,234.56` noutra. Quem formata decimal aqui é
   * `@br-a-vera/composition/format/decimal`, que agrupa milhar sem depender de
   * locale nenhum.
   *
   * ### Onde ela **não** vale
   *
   * Fora dos caminhos abaixo — `packages/collectors`, `tools/`, config — porque
   * ali `Number` converte payload cru e argumento de processo, que é o ofício
   * dele. E fora dos specs: um teste que **demonstra** o defeito precisa poder
   * escrever `Number(a) - Number(b)` para provar que ele colapsa.
   */
  {
    files: FLOAT_RULE_FILES,
    ignores: FLOAT_RULE_IGNORES,
    rules: { 'no-restricted-syntax': ['error', ...FLOAT_EM_NUMERO_FINANCEIRO] },
  },

  /**
   * `apps/web`.
   *
   * Sem `eslint-config-next`: ela traz um segundo resolver e um conjunto de
   * regras que discordaria do dependency-cruiser sobre fronteira — e fronteira
   * aqui tem um dono só. O que sobra é o que o ESLint sabe fazer melhor sozinho.
   *
   * Os globais do browser entram porque Client Components rodam lá; os do Node
   * continuam valendo, porque Server Components e route handlers rodam aqui.
   */
  {
    files: ['apps/web/**/*.{ts,tsx}'],
    languageOptions: {
      globals: { ...globals.node, ...globals.browser },
      parserOptions: { ecmaFeatures: { jsx: true } },
    },
  },

  /** Scripts e ferramentas escrevem no terminal por ofício. */
  {
    files: ['tools/**/*.mjs', 'tools/**/*.ts', 'apps/cli/src/**/*.ts'],
    rules: { 'no-console': 'off' },
  },

  /** Config em CommonJS. */
  {
    files: ['**/*.cjs'],
    languageOptions: { sourceType: 'commonjs', globals: { ...globals.node } },
  },
);
