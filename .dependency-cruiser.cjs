/**
 * Regras de fronteira do monólito modular.
 *
 * Cada regra aqui é uma fronteira de docs/plan/README.md. É o que impede o
 * monólito de virar bola de lama: a fronteira deixa de ser convenção e passa a
 * ser gate.
 *
 * `npm run arch:check` roda estas regras contra o código real.
 * `npm run arch:test` prova que cada uma de fato pega a violação que promete.
 */

/** Contextos de `packages/core/src`, com `shared` como exceção universal. */
const CORE_CONTEXT = '^packages/core/src/([^/]+)/';

/**
 * Arquivos de teste.
 *
 * Ficam isentos das regras de **camada**: um teste de integração existe
 * justamente para ligar as implementações reais, e um teste de use case usa o
 * dublê in-memory que mora em `infra`. As demais regras — quarentena, ciclos,
 * fronteira entre pacotes — continuam valendo para eles.
 */
const SPEC_FILES = '\\.(spec|int-spec|contract-spec)\\.ts$';

module.exports = {
  forbidden: [
    /* ---------------------------------------------------------------- */
    /* Camadas dentro de um contexto                                     */
    /* ---------------------------------------------------------------- */
    {
      name: 'domain-nao-conhece-application-nem-infra',
      severity: 'error',
      comment:
        'O domínio é o centro: ele não sabe que existe caso de uso, banco ou HTTP. ' +
        'Se precisa de algo de fora, declare um port em application/ports.',
      from: { path: '^packages/core/src/[^/]+/domain/', pathNot: SPEC_FILES },
      to: { path: '^packages/core/src/[^/]+/(application|infra)/' },
    },
    {
      name: 'application-nao-conhece-infra',
      severity: 'error',
      comment:
        'Caso de uso depende de interface, não de implementação. A escolha do ' +
        'repositório concreto é do composition root.',
      from: { path: '^packages/core/src/[^/]+/application/', pathNot: SPEC_FILES },
      to: { path: '^packages/core/src/[^/]+/infra/' },
    },

    /* ---------------------------------------------------------------- */
    /* Fronteira entre contextos                                         */
    /* ---------------------------------------------------------------- */
    {
      name: 'contexto-nao-atravessa-contexto',
      severity: 'error',
      comment:
        'Contexto A fala com B por port declarado em A/application/ports ou por ' +
        'evento de domínio — nunca importando o domínio ou a infra de B. ' +
        'Exceção única: shared, que é o kernel.',
      from: {
        path: CORE_CONTEXT,
        pathNot: ['^packages/core/src/shared/', SPEC_FILES],
      },
      to: {
        path: CORE_CONTEXT,
        pathNot: ['^packages/core/src/$1/', '^packages/core/src/shared/'],
      },
    },

    /* ---------------------------------------------------------------- */
    /* Fronteira entre pacotes                                           */
    /* ---------------------------------------------------------------- */
    {
      name: 'core-nao-conhece-framework',
      severity: 'error',
      comment:
        'packages/core é TypeScript puro. React e Next pertencem a apps/web.',
      from: { path: '^packages/core/src/' },
      /*
       * Sem `dependencyTypes`: o caminho já ancora em `node_modules/`, e filtrar
       * por `npm` deixava passar o caso mais provável — o pacote **não**
       * declarado, que o resolvedor classifica como `npm-no-pkg`. Era assim que
       * um `import 'react'` dentro do domínio saía do gate acusado só de ser
       * dependência não declarada.
       */
      to: { path: '(^|/)node_modules/(react|react-dom|next|commander)($|/)' },
    },
    {
      name: 'core-nao-conhece-os-outros-pacotes',
      severity: 'error',
      comment:
        'O domínio é folha do grafo: quem monta as pontas é o composition root.',
      from: { path: '^packages/core/src/' },
      to: { path: '^packages/(collectors|composition)/' },
    },
    {
      name: 'driver-de-banco-so-na-infra',
      severity: 'error',
      comment:
        'libsql e drizzle só existem em infra/db. Domínio e aplicação falam com ' +
        'repositório, não com SQL.',
      from: { path: '^packages/core/src/', pathNot: '^packages/core/src/[^/]+/infra/db/' },
      /* Sem `dependencyTypes`, pela mesma razão da regra do framework. */
      to: { path: '(^|/)node_modules/(@libsql/client|drizzle-orm|drizzle-kit)($|/)' },
    },
    {
      name: 'collectors-e-folha',
      severity: 'error',
      comment:
        'A camada de coleta não conhece domínio nem aplicação (ADR-0008). O único ' +
        'contrato de saída é o ISnapshotSink, injetado de fora.',
      from: { path: '^packages/collectors/src/' },
      to: { path: '^(packages/(core|composition)|apps)/' },
    },
    {
      name: 'pacotes-nao-conhecem-apps',
      severity: 'error',
      comment: 'As setas nunca sobem: pacote não sabe qual aplicação o consome.',
      from: { path: '^packages/' },
      to: { path: '^apps/' },
    },
    {
      name: 'apps-nao-alcancam-infra-de-contexto',
      severity: 'error',
      comment:
        'Aplicação resolve pelo container, não instancia repositório. ' +
        'shared/infra/db é a exceção: é ciclo de vida do banco, não regra de negócio.',
      from: { path: '^apps/' },
      to: {
        path: '^packages/core/src/[^/]+/infra/',
        pathNot: '^packages/core/src/shared/infra/',
      },
    },
    {
      name: 'componente-nao-alcanca-o-container',
      severity: 'error',
      comment:
        'Componente recebe dado por prop. Importar o composition root de dentro ' +
        'de um componente arrasta container, conexão de banco e casos de uso ' +
        'para o grafo do cliente — e o `server-only` só reclama quando já estão ' +
        'lá. Vocabulário de apresentação (diagnostics/format) segue permitido: ' +
        'é constante, sem dependência nenhuma.',
      from: { path: '^apps/web/src/components/', pathNot: SPEC_FILES },
      to: {
        path:
          '^packages/composition/src/' +
          '(index\\.ts$|create-container|container/|database\\.ts$|modules/|tokens\\.ts$)',
      },
    },
    {
      name: 'app-router-nao-alcanca-infra',
      severity: 'error',
      comment:
        'Rotas do Next leem por query service e escrevem por use case — nunca ' +
        'tocam infraestrutura direto.',
      from: { path: '^apps/web/src/app/' },
      to: { path: '^packages/core/src/[^/]+/infra/' },
    },

    /* ---------------------------------------------------------------- */
    /* Higiene do grafo                                                  */
    /* ---------------------------------------------------------------- */
    {
      name: 'sem-ciclos',
      severity: 'error',
      comment: 'Dependência circular esconde uma fronteira que não foi decidida.',
      from: {},
      to: { circular: true },
    },
    {
      name: 'sem-dependencia-nao-declarada',
      severity: 'error',
      comment:
        'Pacote usado precisa estar no package.json do workspace que o usa — ' +
        'senão funciona só por hoisting e quebra em outra máquina.',
      from: {},
      /*
       * `vitest` é isento pela mesma razão que já o isenta na regra seguinte: o
       * runner é **um só**, declarado na raiz, e `vitest.config.ts` orquestra os
       * workspaces por `test.projects`. Declará-lo cinco vezes fixaria cinco
       * faixas de versão para um binário que precisa ser o mesmo.
       */
      to: {
        dependencyTypes: ['npm-no-pkg', 'npm-unknown'],
        pathNot: '(^|/)node_modules/(vitest|@vitest)($|/)',
      },
    },
    {
      name: 'sem-producao-dependendo-de-dev',
      severity: 'error',
      comment: 'Código de produção não pode depender de devDependency.',
      /*
       * `tools/` é ferramenta do repositório, não código entregue: um script de
       * gate que importa `dependency-cruiser` está usando a devDependency para
       * exatamente o que ela existe.
       */
      from: {
        pathNot: [
          '\\.spec\\.ts$',
          '\\.int-spec\\.ts$',
          '\\.contract-spec\\.ts$',
          '^tools/',
          /* Config do próprio drizzle-kit: nunca entra no grafo de runtime. */
          '^packages/core/drizzle\\.config\\.ts$',
        ],
      },
      to: { dependencyTypes: ['npm-dev'], pathNot: '(^|/)node_modules/(vitest|@vitest)($|/)' },
    },
  ],

  options: {
    doNotFollow: { path: 'node_modules' },
    exclude: {
      path: [
        /*
         * A árvore falsa do `arch:test`. Ela existe **para** violar, e quem a
         * cruza é `tools/arch/verify-rules.mjs`, que sobrepõe este `exclude` e
         * usa a própria pasta como `baseDir` — só assim os caminhos casam com os
         * `^packages/` e `^apps/` das regras.
         *
         * Sem esta linha, as regras que **não** são ancoradas em caminho —
         * ciclos, dependência não declarada, dev-dependency em produção — seriam
         * acusadas de verdade aqui, e as fixtures dessas três seriam
         * impossíveis de escrever.
         */
        '^tools/arch/fixtures/',
        /*
         * SQL gerado e o journal do drizzle. **Ancorado**, e a âncora é o ponto.
         *
         * Era `/migrations/`, que casa em qualquer profundidade: um
         * `packages/core/src/<ctx>/infra/db/migrations/` — o layout que um
         * contexto novo convida — saía inteiro do grafo, e com ele **todas** as
         * regras de fronteira. Verificado: um arquivo ali importando `infra` a
         * partir de `domain` e `react` a partir de `core` produzia zero
         * violações.
         *
         * É o mesmo defeito do `coverage/` sem âncora no `.gitignore`, que no
         * projeto de origem engoliu quatro arquivos de código por PRs a fio.
         * Exclusão sem âncora é a forma mais barata de um gate deixar de checar
         * sem que nada mude de cor.
         */
        '^packages/core/migrations/',
        '^data/',
        // Saída do `next typegen`/`next build`. Código gerado não tem fronteira
        // a respeitar, e crawlear artefato de build faz o gate depender de o
        // build ter rodado antes.
        '/\\.next/',
        '/next-env\\.d\\.ts$',
      ],
    },
    tsPreCompilationDeps: true,
    tsConfig: { fileName: 'tsconfig.base.json' },
    enhancedResolveOptions: {
      exportsFields: ['exports'],
      conditionNames: ['import', 'require', 'node', 'default'],
      // `.css` está na lista para que `import './globals.css'` no layout do
      // Next resolva como arquivo local. Sem isso vira import irresolúvel e a
      // regra `sem-dependencia-nao-declarada` acusa uma violação que não existe.
      extensions: ['.ts', '.js', '.mjs', '.cjs', '.tsx', '.json', '.css'],
      mainFields: ['module', 'main'],
    },
    reporterOptions: {
      text: { highlightFocused: true },
    },
  },
};
