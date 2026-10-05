import { readdirSync, readFileSync } from 'node:fs';
import { join, sep } from 'node:path';

import { describe, expect, it } from 'vitest';

import { findRepositoryRoot } from './database';

/**
 * A guarda da exclusão de cobertura.
 *
 * ### Por que ela existe
 *
 * O `vitest.config.ts` esconde da cobertura os arquivos **só de tipo** — os
 * ports de repositório em `domain/` —, porque o v8 os reporta como 0% e o
 * número de `domain/` sairia abaixo do real por um artefato de medição.
 *
 * ⚠️ **Uma exclusão por glob é exatamente onde código sem teste se esconde.** No
 * dia em que alguém puser uma função dentro de um `<agregado>.repository.ts` — um
 * type guard, um construtor de query, um default —, ela sai da conta em silêncio e
 * a meta de 95% passa a ser calculada sobre menos código do que declara. Este spec
 * é a diferença entre uma exclusão justificada e um buraco: ele falha quando um
 * arquivo escondido deixa de ser só de tipo.
 *
 * É o mesmo desenho do `arch:test` e do `lint:test` — provar que a regra pega o
 * que ela promete pegar, em vez de confiar que pega.
 */

/** Os globs de `coverage.exclude` que este spec cobre, em forma de predicado. */
function ehExclusaoDeTipo(caminhoRelativo: string): boolean {
  if (!caminhoRelativo.includes(`${sep}domain${sep}`)) return false;

  return caminhoRelativo.endsWith('.repository.ts');
}

/**
 * Código que existe em runtime, depois de tirar comentários.
 *
 * Um arquivo só de tipo tem `import type`, `export interface`, `export type` e
 * comentários — e nada que sobreviva à compilação.
 */
const RUNTIME = /^\s*export\s+(const|function|class|enum|abstract class|default)\b|^\s*(const|function|class)\s+\w+\s*[=(]/m;

function semComentarios(fonte: string): string {
  return fonte.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');
}

function arquivosFonte(raiz: string): readonly string[] {
  const encontrados: string[] = [];

  for (const pacote of ['packages', 'apps']) {
    const base = join(raiz, pacote);

    for (const workspace of readdirSync(base, { withFileTypes: true })) {
      if (!workspace.isDirectory()) continue;

      const src = join(base, workspace.name, 'src');

      let entradas;
      try {
        entradas = readdirSync(src, { recursive: true, withFileTypes: true });
      } catch {
        continue; // Workspace sem `src/` — `tools/`, por exemplo.
      }

      for (const entrada of entradas) {
        if (!entrada.isFile() || !entrada.name.endsWith('.ts')) continue;
        encontrados.push(join(entrada.parentPath, entrada.name));
      }
    }
  }

  return encontrados;
}

describe('exclusões de cobertura — o que está escondido é mesmo só de tipo', () => {
  const raiz = findRepositoryRoot();
  const escondidos = raiz === null ? [] : arquivosFonte(raiz).filter(ehExclusaoDeTipo);

  it('o predicado casa o que a exclusão promete esconder', () => {
    /*
     * Ainda não há port de repositório em `domain/` — nenhum contexto de negócio
     * existe —, então a lista real está vazia. Sem esta asserção, um predicado
     * quebrado faria o spec continuar verde medindo conjunto nenhum, e seguiria
     * assim depois que os ports chegassem. Um teste vacuamente verde é pior que
     * um teste ausente, porque ele afirma.
     */
    expect(raiz).not.toBeNull();
    expect(ehExclusaoDeTipo(join('packages', 'core', 'src', 'x', 'domain', 'x.repository.ts'))).toBe(
      true,
    );
    expect(ehExclusaoDeTipo(join('packages', 'core', 'src', 'x', 'infra', 'x.repository.ts'))).toBe(
      false,
    );
  });

  it('⚠️ **nenhum arquivo escondido tem código em runtime**', () => {
    const comCodigo = escondidos
      .filter((caminho) => RUNTIME.test(semComentarios(readFileSync(caminho, 'utf8'))))
      .map((caminho) => caminho.replace(`${raiz ?? ''}${sep}`, ''));

    /*
     * A mensagem diz o que fazer: ou o código sai do arquivo de port, ou o
     * arquivo sai da exclusão em `vitest.config.ts` e passa a ser medido.
     */
    expect(comCodigo).toEqual([]);
  });
});
