# ADR-0005 — Validação com Zod preservando o Notification Pattern

**Status:** aceito · **Data:** 2026-09-02 (herdada do marketflix)

## Contexto

O FC3 valida agregados com `class-validator` através de `ClassValidatorFields`, que implementa
`IValidatorFields` e acumula erros em um `Notification`. O agregado carrega o `Notification`, e o
use case lança `EntityValidationError` quando há erros.

A camada de coleta já valida payload e entrada com Zod. Manter as duas bibliotecas significa dois
vocabulários de validação no mesmo repositório — e `class-validator` exige decorators, que a
[ADR-0003](./0003-di-manual-sem-nestjs.md) recusou.

## Decisão

Manter **toda** a arquitetura de validação do FC3 — `Notification`, `IValidatorFields`,
`EntityValidationError`, validação por grupos de campos — e trocar apenas a implementação, em
`ZodValidatorFields<T>` (`packages/core/src/shared/domain/validators/`). A interface consumida pelos
agregados é idêntica à do FC3; um validator concreto só declara o schema.

## Consequências

**Positivas:** uma única biblioteca de validação no monorepo; sem decorators; `z.infer` dá tipos
derivados do schema; os mesmos schemas servem para validar entrada de Server Action, saída de LLM e
invariantes de agregado; refinements expressam regras cruzadas entre campos.

**Negativas:** validação por grupos precisa ser implementada à mão — aqui é `ZodObject.pick()` sobre
a lista de campos, com duas consequências:

- campo inexistente na lista **lança** `InvalidArgumentError` em vez de ser ignorado; ignorar faria
  `validate(n, data, ['nomee'])` não validar nada e retornar `true`, a pior falha possível numa
  camada de validação;
- schema com regra entre campos (`refine`/`superRefine`) **não admite** validação parcial — o Zod
  recusa o `pick`, e com razão: não dá para checar `inicio ≤ fim` olhando só para `inicio`. A recusa
  é traduzida em erro de domínio para não vazar a exceção da biblioteca.
