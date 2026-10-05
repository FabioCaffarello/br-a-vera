declare const TOKEN_TYPE: unique symbol;

/**
 * Chave tipada de injeção.
 *
 * O FC3 usa strings como token (`provide: 'CategoryRepository'`), e o
 * [ADR-0003](../../../../docs/adr/0003-di-manual-sem-nestjs.md) registrava
 * como consequência negativa que "um typo vira erro de runtime".
 *
 * Aqui o token é um objeto com o tipo do que ele resolve embutido na fase de
 * tipos. A identidade é por referência, então `container.get(TOKENS.database)`
 * já vem tipado e um typo é erro de compilação. O formato de declaração dos
 * providers continua o do FC3.
 */
export interface Token<T> {
  readonly description: string;
  /** Só existe em tempo de compilação — nunca é lido. */
  readonly [TOKEN_TYPE]?: T;
}

/**
 * O registro global de tokens, e por que ele precisa existir.
 *
 * **A identidade por referência quebra quando o mesmo módulo é avaliado duas
 * vezes**, e no Next isso é rotina: `instrumentation.ts` roda num grafo de
 * módulos e um Server Component em outro. O container é compartilhado — ele
 * mora em `globalThis`, justamente para o Fast Refresh não vazar conexão —, mas
 * os objetos de token não eram: cada grafo criava os seus, e o `Map` do
 * container, que compara por referência, não achava nenhum.
 *
 * O sintoma é bem particular: `No provider registered for AlgumUseCase`
 * seguido da lista de registrados **com `AlgumUseCase` dentro**. No projeto de
 * origem, foi assim que apareceu, na primeira tela que resolveu um use case.
 *
 * Internar por descrição resolve porque o token passa a ser único por nome no
 * processo inteiro, como o `Symbol.for` faz para símbolos. O `Symbol.for` puro
 * não serve: o token precisa carregar o tipo de fase, e símbolo não carrega.
 *
 * A consequência a saber: **duas descrições iguais são o mesmo token**, ainda
 * que declaradas em arquivos diferentes. É o comportamento certo — dois tokens
 * com o mesmo nome já seriam um bug —, e o registro apenas o torna explícito em
 * vez de silencioso.
 */
const REGISTRY = Symbol.for('bravera.container.tokens');

type Registry = Map<string, Token<unknown>>;

function registry(): Registry {
  const store = globalThis as typeof globalThis & { [REGISTRY]?: Registry };

  store[REGISTRY] ??= new Map<string, Token<unknown>>();

  return store[REGISTRY];
}

export function token<T>(description: string): Token<T> {
  const interned = registry();
  const existing = interned.get(description);

  if (existing !== undefined) return existing as Token<T>;

  const created = Object.freeze({ description }) as Token<unknown>;

  interned.set(description, created);

  return created as Token<T>;
}

export type TokenType<T> = T extends Token<infer U> ? U : never;

export type TokenTypes<D extends readonly Token<unknown>[]> = {
  -readonly [K in keyof D]: TokenType<D[K]>;
};
