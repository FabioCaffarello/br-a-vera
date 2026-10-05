# ADR-0006 — Procedência obrigatória em todo valor

**Status:** aceito · **Data:** 2026-09-02 (herdada do marketflix; revisada em 2026-10-04)

## Contexto

Uma plataforma de diligência precisa distinguir, sem ambiguidade, o dado observado numa fonte, o
valor calculado a partir dele, a premissa e a interpretação. Precisa também que um modelo de
linguagem não invente fatos, e que toda conclusão importante seja rastreável até a origem.

Essas exigências costumam virar parágrafos de prompt e disciplina de revisão — e falham em silêncio
na primeira vez que alguém tem pressa.

## Decisão

Tornar a procedência parte do **tipo**, não da convenção.

1. Nenhum valor numérico de domínio circula como `number`. Circula como `Measurement<T>`, que exige
   `Provenance` no construtor (`packages/core/src/shared/domain/provenance/`). Não há sobrecarga sem
   procedência.
2. `Provenance.kind` tem cinco origens, com invariantes validadas na construção:

   | origem | exige | quem assina |
   |---|---|---|
   | `OBSERVED` | `SourceRef` (snapshot + JSON Pointer) | `SYSTEM` |
   | `DECLARED` | referência ao registro onde a pessoa declarou | `HUMAN` |
   | `CALCULATED` | `formulaId` e `inputs` | `SYSTEM` |
   | `ASSUMED` | `rationale` | qualquer um |
   | `INTERPRETED` | `rationale` | `LLM` ou `HUMAN`, nunca `SYSTEM` |

3. **Todo insumo de um `CALCULATED` precisa ser `OBSERVED`, `DECLARED` ou `CALCULATED`.** Um valor
   interpretado é estruturalmente incapaz de contaminar um cálculo — é a parede que importa.
4. `DECLARED` é um fato que uma pessoa testemunhou e assina, e **não substitui fato de fonte**: um
   dado que uma fonte publica entra como `OBSERVED`, pelo coletor, e não por alguém digitando o
   documento da fonte.
5. Dinheiro, percentual e razão são `Money`, `Percentage` e `Ratio` sobre `Decimal`; no banco,
   `TEXT`. A proibição de ponto flutuante **vale também na apresentação**: quem converte decimal em
   texto é `@br-a-vera/composition/format/decimal`, e um `no-restricted-syntax` recusa aritmética e
   arredondamento sobre `Number()`/`parseFloat()` — provado por `npm run lint:test`.

## Consequências

**Positivas:** "nenhum número sem procedência" deixa de ser aspiração e vira propriedade do sistema;
rastreabilidade clicável na UI sai de graça; um valor interpretado não contamina um cálculo.

**Negativas:** verbosidade real — construir um `Measurement` é mais trabalhoso que escrever `12.34`;
custo de armazenamento por fato; a fronteira entre `CALCULATED` e `ASSUMED` exige julgamento em
alguns casos (convenção: uma fórmula que embute uma premissa é `CALCULATED` com `formulaId` que
nomeia a premissa).

⚠️ **A regra 5 não tem asterisco para a apresentação.** `(3.9 * 0.35).toFixed(2)` devolve `1.36`, e a
convenção deste repositório (`ROUND_HALF_UP`, em `decimal.ts`) devolve `1.37`. No projeto de origem,
a mesma família de defeito apareceu três vezes antes de virar gate — e três vezes é padrão.

**Este é o ADR de maior impacto do projeto.** Ele encarece cada linha de código do domínio e é o
único motivo pelo qual a promessa de auditabilidade é verificável.
