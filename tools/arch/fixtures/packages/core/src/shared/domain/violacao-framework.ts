// Viola: core-nao-conhece-framework · sem-dependencia-nao-declarada
//
// `react` é dependência de `apps/web`, e o domínio não conhece framework nenhum.
// A mesma linha prova a segunda regra: nenhum `package.json` acima deste arquivo
// declara `react`, então ela é `npm-no-pkg`.
import 'react';
export const framework = 1;
