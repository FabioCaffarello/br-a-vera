// Viola: sem-producao-dependendo-de-dev
//
// `globals` é devDependency da raiz, e este arquivo não é spec. `vitest` não
// serve de prova: a regra o isenta de propósito, porque teste pode usá-lo.
import 'globals';
export const dev = 1;
