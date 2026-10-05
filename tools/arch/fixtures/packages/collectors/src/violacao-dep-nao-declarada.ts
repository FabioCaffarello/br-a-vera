// Viola: sem-dependencia-nao-declarada
//
// `eventemitter2` está em `packages/core`, e nenhum `package.json` acima deste
// arquivo o declara: funciona só por hoisting, e quebra em outra máquina.
import 'eventemitter2';
export const naoDeclarada = 1;
