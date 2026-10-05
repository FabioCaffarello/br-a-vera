#!/usr/bin/env node
/**
 * Prova que as regras de fronteira pegam o que prometem.
 *
 * Cruza `tools/arch/fixtures/`, uma árvore falsa com violações deliberadas, e
 * exige que cada regra esperada apareça. Uma regra que deixou de funcionar —
 * porque um caminho mudou ou um `pathNot` ficou largo demais — falha aqui.
 *
 * Sem isto, `arch:check` poderia passar por não estar checando nada.
 */
import { fileURLToPath } from 'node:url';

import { cruise } from 'dependency-cruiser';

import config from '../../.dependency-cruiser.cjs';

const FIXTURES = fileURLToPath(new URL('./fixtures', import.meta.url));

/**
 * Regra → violação que ela precisa pegar na árvore de fixtures.
 *
 * **São todas as do `.dependency-cruiser.cjs`, e a lista é conferida contra
 * ele** — uma regra sem fixture passaria no `arch:check` sem que nada provasse
 * que ainda pega alguma coisa. Três delas não são ancoradas em caminho (ciclo,
 * dependência não declarada, dev-dependency em produção), e por isso a árvore
 * falsa fica fora do `exclude` do gate real.
 */
const EXPECTED = [
  'domain-nao-conhece-application-nem-infra',
  'application-nao-conhece-infra',
  'contexto-nao-atravessa-contexto',
  'core-nao-conhece-framework',
  'core-nao-conhece-os-outros-pacotes',
  'driver-de-banco-so-na-infra',
  'collectors-e-folha',
  'pacotes-nao-conhecem-apps',
  'apps-nao-alcancam-infra-de-contexto',
  'app-router-nao-alcanca-infra',
  'componente-nao-alcanca-o-container',
  'sem-ciclos',
  'sem-dependencia-nao-declarada',
  'sem-producao-dependendo-de-dev',
];

/**
 * O que é permitido e precisa continuar sendo.
 *
 * Uma regra larga demais passa no bloco acima — ela pega a violação — e só
 * aparece aqui. `ok-usa-shared`: importar o kernel a partir de outro contexto.
 * `ok-usa-format`: um componente importar vocabulário de apresentação.
 */
const MUST_NOT_FLAG = ['ok-usa-shared', 'ok-usa-format'];

/**
 * Exclusões que podem casar em qualquer profundidade, e por que cada uma pode.
 *
 * **Uma exclusão sem âncora é a forma mais barata de um gate parar de checar.**
 * Ela não falha, não avisa e não muda de cor: os arquivos simplesmente somem do
 * grafo, e toda regra de fronteira deixa de valer para eles. No projeto de origem,
 * essa forma custou caro três vezes — `coverage/` no `.gitignore` engolindo código,
 * `^node_modules/` deixando quatro regras inertes, e `/migrations/` abrindo um
 * buraco por diretório de contexto.
 *
 * Por isso a regra aqui é: **toda exclusão é ancorada em `^`**, e a exceção
 * precisa de nome e de razão.
 */
const UNANCHORED_EXCLUDES_ALLOWED = new Map([
  [
    '/\\.next/',
    'saída do next build/typegen, e ela aparece em qualquer app do workspace',
  ],
  [
    '/next-env\\.d\\.ts$',
    'gerado pelo next typegen ao lado de cada app; casa por nome de arquivo, não por diretório',
  ],
]);

// Os caminhos das regras são relativos à raiz do repositório, então a árvore de
// fixtures precisa ser cruzada a partir dela mesma como base.
const result = await cruise(
  ['.'],
  {
    ...config.options,
    // A API programática recebe as regras em `ruleSet`; o arquivo de config as
    // declara na raiz.
    ruleSet: { forbidden: config.forbidden },
    baseDir: FIXTURES,
    exclude: { path: ['^node_modules/'] },
    tsConfig: undefined,
    validate: true,
  },
);

const violations = result.output.summary.violations ?? [];
const triggered = new Set(violations.map((violation) => violation.rule.name));

const missing = EXPECTED.filter((rule) => !triggered.has(rule));
const falsePositive = violations.filter((violation) =>
  MUST_NOT_FLAG.some((allowed) => violation.from.includes(allowed)),
);

for (const rule of EXPECTED) {
  process.stdout.write(`  ${triggered.has(rule) ? '✓' : '✗'}  ${rule}\n`);
}

if (falsePositive.length > 0) {
  process.stdout.write(
    `\n  ✗  falso positivo: importar shared de outro contexto foi acusado por ` +
      `${falsePositive.map((v) => v.rule.name).join(', ')}\n`,
  );
}

/*
 * A lista `EXPECTED` é escrita à mão, e uma lista escrita à mão fica para trás.
 * Uma regra nova no `.dependency-cruiser.cjs` sem fixture falha aqui — que é a
 * única forma de a promessa do cabeçalho daquele arquivo continuar verdadeira.
 */
const unproven = config.forbidden
  .map((rule) => rule.name)
  .filter((name) => !EXPECTED.includes(name));

if (unproven.length > 0) {
  process.stdout.write(`\n  ✗  regra sem fixture: ${unproven.join(', ')}\n`);
}

/* Ver `UNANCHORED_EXCLUDES_ALLOWED`: exclusão larga não falha, ela emudece. */
const unanchored = (config.options.exclude?.path ?? []).filter(
  (pattern) => !pattern.startsWith('^') && !UNANCHORED_EXCLUDES_ALLOWED.has(pattern),
);

if (unanchored.length > 0) {
  process.stdout.write(
    `\n  ✗  exclusão sem âncora: ${unanchored.join(', ')}\n` +
      `      Uma exclusão que casa em qualquer profundidade tira arquivos do grafo em\n` +
      `      silêncio, e com eles todas as regras acima. Ancore em '^', ou declare a\n` +
      `      exceção com a razão em UNANCHORED_EXCLUDES_ALLOWED.\n`,
  );
}

if (
  missing.length > 0 ||
  falsePositive.length > 0 ||
  unproven.length > 0 ||
  unanchored.length > 0
) {
  process.stderr.write(
    `\nRegras que não pegaram a violação esperada: ${missing.join(', ') || 'nenhuma'}\n`,
  );
  process.exitCode = 1;
} else {
  process.stdout.write(
    `\n  ${EXPECTED.length} regras verificadas contra violações deliberadas.\n` +
      `  ${config.options.exclude.path.length} exclusões conferidas: nenhuma tira código do grafo por acidente.\n`,
  );
}
