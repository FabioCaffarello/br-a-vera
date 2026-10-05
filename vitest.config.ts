import { fileURLToPath } from 'node:url';

import { defineConfig } from 'vitest/config';

/**
 * O alias `@/` do Next/shadcn, resolvido igual ao `tsconfig.base.json`.
 *
 * Só `apps/web` usa, mas fica em todos os projetos porque declarar por projeto
 * exigiria ramificar o `map` — e um spec da web que use `@/` precisa resolver
 * sem que ninguém lembre de vir aqui ligar.
 */
const WEB_SRC_ALIAS = { '@': fileURLToPath(new URL('./apps/web/src', import.meta.url)) };

/**
 * Convenção de nomes:
 *
 * - `*.spec.ts`          unidade — domínio e use cases, sem I/O
 * - `*.int-spec.ts`      integração — repositórios contra SQLite de verdade
 * - `*.contract-spec.ts` contrato — coletores e normalizadores sobre fixtures
 *
 * O padrão do vitest só reconhece `.spec.`/`.test.` com ponto, então o
 * `include` precisa ser declarado. E como ele não propaga da raiz para projetos
 * definidos por glob, os projetos são declarados um a um.
 */
const TEST_INCLUDE = [
  'src/**/*.spec.ts',
  'src/**/*.int-spec.ts',
  'src/**/*.contract-spec.ts',
];

/** Os workspaces, um projeto cada. */
const PROJECT_ROOTS = [
  'packages/collectors',
  'packages/composition',
  'packages/core',
  'apps/cli',
  'apps/web',
];

export default defineConfig({
  test: {
    projects: PROJECT_ROOTS.map((root) => ({
      // O nome vem do diretório: declarar `root` faz o vitest perder o nome do
      // pacote, e a saída vira "|1|", "|2|" — ilegível com cinco projetos.
      test: { name: `@br-a-vera/${root.split('/')[1]}`, root, include: TEST_INCLUDE },
      resolve: { alias: WEB_SRC_ALIAS },
    })),
    coverage: {
      provider: 'v8',
      reporter: ['text', 'html'],
      include: ['packages/*/src/**', 'apps/*/src/**'],
      exclude: [
        '**/*.spec.ts',
        '**/*.int-spec.ts',
        '**/*.contract-spec.ts',
        // Arquivos só de tipo: sem código em runtime, sempre 0% no v8.
        '**/*interface.ts',
        '**/search-input.ts',
        '**/package-info.ts',
        /*
         * ⚠️ **Os ports de repositório são a mesma categoria.** O repositório
         * nomeia seus ports `<agregado>.repository.ts`, e não `*interface.ts` —
         * sem esta linha, arquivos sem uma linha de runtime entram na conta como
         * 0% e a meta de `domain/` parece descumprida por um artefato de medição.
         * No projeto de origem, isso tirou quatro pontos do número real.
         *
         * O glob é preso a `domain/` de propósito: `shared/infra/db/in-memory/
         * in-memory.repository.ts` é implementação, tem código, e precisa ser
         * medida. O `coverage-exclusions.spec.ts` prova que cada arquivo que este
         * glob esconde é mesmo só de tipo — sem isso, a exclusão vira o lugar
         * onde código sem teste se esconde.
         */
        '**/domain/**/*.repository.ts',
        // Helpers de teste — `core/shared/infra/testing/` e `collectors/src/testing/`.
        '**/testing/**',
      ],
      /*
       * ⚠️ **A meta de `domain/` é exigível.** O `CLAUDE.md` declara *"≥95% no
       * domínio"*, e sem `thresholds` nada a mediria — `npm run verify` não roda
       * cobertura. Uma meta que ninguém verifica é uma intenção, e este
       * repositório trata essa diferença como defeito: é a mesma família de um
       * `arch:test` que provasse só parte das regras.
       *
       * O gate vive em `npm run test:coverage`, e **não** no `verify`: instrumentar
       * o v8 multiplica o tempo da suíte, e um gate que torna o comando pré-commit
       * lento é um gate que as pessoas contornam.
       *
       * `branches` fica de fora porque o `CLAUDE.md` não a declara, e inventar um
       * número aqui seria criar uma régua que ninguém decidiu.
       */
      thresholds: {
        '**/domain/**': { statements: 95, lines: 95, functions: 95 },
      },
    },
  },
});
