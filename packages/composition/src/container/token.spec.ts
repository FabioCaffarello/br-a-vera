import { describe, expect, it } from 'vitest';

import { token } from './token';

describe('token', () => {
  it('**dois tokens com a mesma descrição são o mesmo token**', () => {
    /*
     * É a propriedade que faz o container sobreviver a duas cópias do módulo.
     * No Next, `instrumentation.ts` roda num grafo e um Server Component em
     * outro; o container é compartilhado por `globalThis`, mas os objetos de
     * token não eram — cada grafo criava os seus, e o `Map`, que compara por
     * referência, não achava nenhum.
     *
     * O sintoma era particular: `No provider registered for AlgumUseCase`
     * seguido da lista de registrados **com `AlgumUseCase` dentro**.
     */
    expect(token<string>('MesmaCoisa')).toBe(token<string>('MesmaCoisa'));
  });

  it('descrições diferentes são tokens diferentes', () => {
    expect(token<string>('Um')).not.toBe(token<string>('Outro'));
  });

  it('o token é congelado: ninguém reescreve a descrição depois', () => {
    const declared = token<string>('Congelado');

    expect(Object.isFrozen(declared)).toBe(true);
    expect(declared.description).toBe('Congelado');
  });
});
