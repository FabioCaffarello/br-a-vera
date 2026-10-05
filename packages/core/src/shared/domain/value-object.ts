import { isDeepStrictEqual } from 'node:util';

/**
 * Objeto de valor: identidade definida pelo conteúdo, não por um id.
 *
 * Portado de FC3. Única mudança: `isDeepStrictEqual` do Node no lugar do
 * `isEqual` do lodash — mesma semântica para o que usamos aqui (comparação
 * estrutural, `NaN` igual a `NaN`), sem trazer 70 pacotes para o grafo.
 */
export abstract class ValueObject {
  public equals(vo: this): boolean {
    if (vo === null || vo === undefined) {
      return false;
    }

    if (vo.constructor.name !== this.constructor.name) {
      return false;
    }

    return isDeepStrictEqual(vo, this);
  }
}
