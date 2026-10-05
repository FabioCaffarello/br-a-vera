# Fixtures de violação

Árvore falsa que reproduz o layout real, com **violações deliberadas** de cada
regra de `.dependency-cruiser.cjs`.

`npm run arch:test` cruza esta árvore e exige que cada regra apareça. Uma regra
que deixa de pegar sua violação — porque o caminho mudou, porque um `pathNot`
ficou largo demais — falha o gate.

Sem isto, o `arch:check` poderia passar por não estar checando nada.
