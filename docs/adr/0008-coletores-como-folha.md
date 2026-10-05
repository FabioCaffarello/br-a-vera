# ADR-0008 — A camada de coleta é folha: não conhece domínio nem banco

**Status:** aceito · **Data:** 2026-10-04 (generaliza a ADR-0009 do marketflix)

## Contexto

Coletar é falar HTTP com uma fonte externa — credencial, rate limit, retry, contrato de payload — e
guardar a resposta crua. Interpretar a resposta é outra coisa: traduzir para o vocabulário do
domínio, com procedência, é decisão de domínio.

Quando os dois se misturam, um campo renomeado pela fonte vira `undefined`, vira `NaN`, vira um
número errado num dossiê — e nada falha alto. E o coletor passa a precisar do domínio para existir,
o que torna impossível testá-lo sozinho.

## Decisão

`packages/collectors` **não importa** `packages/core`, `packages/composition` nem `apps/*`, e o
inverso também vale: `packages/core` não importa `packages/collectors`. As duas regras são do
`arch:check` (`collectors-e-folha`, `core-nao-conhece-os-outros-pacotes`). Quem conhece os dois
lados é o composition root.

- **O único contrato de saída é `ISnapshotSink`**, injetado de fora: o runner entrega o payload cru,
  já validado e redigido, e quem persiste é o contexto de `packages/core` que implementar o sink.
- **Um coletor é declarativo:** `CollectorDefinition` com schema de entrada, `request(input)`, schema
  **estrito** de payload (`.strict()`), TTL, custo, e o contrato com o domínio — as métricas que
  produz, por nome (`MetricKeyRef`), ou `QUALITATIVE`.
- **Contrato quebrado é snapshot, não ausência**: o corpo que o schema recusou é gravado com status
  `CONTRACT_ERROR`, porque ele é a prova do que mudou na fonte (`PayloadContractError`, código de
  saída 4 no CLI).
- **A diferença entre fontes é dado.** `SiteProfile` descreve host, origin, `accept`, autenticação
  (`NONE` · `BEARER` · `API_KEY` · `COOKIE`) e intervalo mínimo; o `CredentialStore` guarda a
  credencial **por site**, e nunca a manda para outro host. Existe um `request()` só.
- **A tabela de fontes nasce vazia** (`DEFAULT_SITE_PROFILES = {}`, `ALL_COLLECTORS = []`). O registry
  valida no boot: id `vendor.site.nome`, site com perfil, autenticação compatível com o site.

## Consequências

**Positivas:** a coleta é testável sem banco e sem domínio, com `fetch` injetado e um sink em memória;
validação de contrato onde costuma não haver; acrescentar uma fonte é acrescentar um perfil e um
coletor, e o registry, o `doctor` e o runner enxergam sozinhos.

**Negativas:** o vocabulário de métricas existe em dois lados (o `produces` do coletor, o catálogo do
domínio), e precisa de um teste que cruze os dois quando o catálogo nascer; o `CollectorRunner` não
está no container enquanto não houver sink.
