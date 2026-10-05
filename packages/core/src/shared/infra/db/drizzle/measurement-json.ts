import { z } from 'zod';

import { Measurement } from '../../../domain/provenance/measurement.vo';
import type { MeasurementValue, Unit } from '../../../domain/provenance/unit';
import type { Currency } from '../../../domain/value-objects/currency';
import { Decimal } from '../../../domain/value-objects/decimal';
import { Money } from '../../../domain/value-objects/money.vo';
import { Percentage } from '../../../domain/value-objects/percentage.vo';
import { Ratio } from '../../../domain/value-objects/ratio.vo';
import { Provenance } from '../../../domain/provenance/provenance.vo';
import { AUTHORS, PROVENANCE_KINDS } from '../../../domain/provenance/provenance-kind';
import { QUALITY_FLAGS } from '../../../domain/provenance/quality-flag';
import { ProvenanceRef } from '../../../domain/provenance/provenance-ref.vo';
import { SourceRef } from '../../../domain/provenance/source-ref.vo';
import { UNITS } from '../../../domain/provenance/unit';
import { CURRENCIES } from '../../../domain/value-objects/currency';
import { Period } from '../../../domain/value-objects/period.vo';

/**
 * A forma em que uma `Measurement` sobrevive numa coluna `TEXT`.
 *
 * Espelha `Measurement.toJSON()`, e o schema existe para que o caminho de volta
 * **falhe alto** quando não bater. Uma medida gravada em versão antiga que hoje
 * não parseia tem de dar erro, não `undefined`: o resultado que a contém é
 * registro de auditoria, e um registro que se lê pela metade mente com
 * aparência de completo.
 */
const measurementJsonSchema = z.object({
  value: z.union([z.string(), z.object({ amount: z.string(), currency: z.enum(CURRENCIES) })]),
  unit: z.enum(UNITS),
  period: z.string().nullable(),
  provenance: z.object({
    kind: z.enum(PROVENANCE_KINDS),
    authoredBy: z.enum(AUTHORS),
    asOf: z.string(),
    sourceRef: z
      .object({
        site: z.string(),
        collectorId: z.string(),
        snapshotId: z.string(),
        pointer: z.string().nullable(),
      })
      .nullable(),
    formulaId: z.string().nullable(),
    inputs: z.array(z.object({ kind: z.enum(PROVENANCE_KINDS), ref: z.string() })),
    methodologyVersion: z.string().nullable(),
    rationale: z.string().nullable(),
    /*
     * Opcional na leitura, e não só anulável: um JSON gravado antes de o campo
     * existir não o traz, e recusá-lo apagaria um registro de auditoria válido.
     */
    recordRef: z.string().nullable().optional(),
  }),
  qualityFlags: z.array(z.enum(QUALITY_FLAGS)),
});

/**
 * `Measurement` → JSON, para gravar numa coluna.
 *
 * **Por que JSON e não uma FK para a tabela de fatos.** A referência é
 * tentadora: a procedência já está lá, e apontar evita copiar. Mas um resultado
 * de auditoria precisa congelar o que leu pelo mesmo motivo que congela a regra
 * que aplicou — *"o checksum da regra protege contra a edição; isto protege
 * contra a leitura"*. Um fato reapresentado ganha um registro novo que
 * substitui o antigo, e uma análise que apontasse para o fato antigo passaria a
 * ser lida contra um número que ninguém viu na época, ou contra nada.
 *
 * Copiar é o preço de o registro de auditoria ser autossuficiente. A cópia não é
 * uma segunda verdade sobre o presente: é o que se acreditava quando a
 * conclusão saiu.
 */
export function measurementToJson(measurement: Measurement): string {
  return JSON.stringify(measurement.toJSON());
}

/** JSON → `Measurement`. Lança quando a forma não bate. */
export function measurementFromJson(raw: string): Measurement {
  const parsed = measurementJsonSchema.parse(JSON.parse(raw));
  const source = parsed.provenance.sourceRef;

  const value =
    typeof parsed.value === 'string'
      ? fromCanonical(parsed.unit, parsed.value, null)
      : fromCanonical(parsed.unit, parsed.value.amount, parsed.value.currency);

  return Measurement.of({
    value,
    unit: parsed.unit,
    period: parsed.period === null ? null : Period.parse(parsed.period),
    qualityFlags: parsed.qualityFlags,
    provenance: Provenance.of({
      kind: parsed.provenance.kind,
      authoredBy: parsed.provenance.authoredBy,
      asOf: new Date(parsed.provenance.asOf),
      sourceRef:
        source === null
          ? null
          : SourceRef.of({
              site: source.site,
              collectorId: source.collectorId,
              snapshotId: source.snapshotId,
              /*
               * `SourceRef.of` exige o pointer; um `null` gravado só existe em
               * medida sem endereço no payload, e aí não há `sourceRef` nenhum.
               */
              pointer: source.pointer ?? '',
            }),
      formulaId: parsed.provenance.formulaId,
      /*
       * **Os insumos voltam, e a versão anterior desta função os descartava.**
       *
       * O comentário que estava aqui dizia que eles eram `Measurement[]`
       * recursivas e que reconstruí-las exigiria conhecer a árvore inteira.
       * Não são: `Provenance` guarda `ProvenanceRef`, que é `{kind, ref}` —
       * plano, e já serializado por `toJSON()`. Descartá-los não truncava a
       * árvore, jogava fora uma lista que estava na coluna.
       *
       * E o descarte não era só perda: `Provenance.of` **recusa** um
       * `CALCULATED` sem insumo, então toda medida calculada explodia ao ser
       * relida. O caminho nunca tinha sido exercitado porque nada relia um run
       * — o CLI grava e imprime o que acabou de calcular. A primeira tela que
       * abriu uma análise gravada quebrou na hora.
       */
      inputs: parsed.provenance.inputs.map((input) =>
        ProvenanceRef.of(input.kind, input.ref),
      ),
      methodologyVersion: parsed.provenance.methodologyVersion,
      rationale: parsed.provenance.rationale,
      /*
       * **O endereço do fato declarado volta também.** Faltava aqui e no schema,
       * e o efeito era o mesmo dos insumos acima: `Provenance.of` recusa um
       * `DECLARED` sem `recordRef`, então toda medida declarada explodia ao ser
       * relida — com o campo gravado na coluna, pelo `toJSON()`.
       */
      recordRef: parsed.provenance.recordRef ?? null,
    }),
  });
}

/**
 * O VO de volta da **forma canônica**, que não é a forma da fonte.
 *
 * **Esta função existe por causa de um defeito que o teste pegou**, e a distinção
 * que ela guarda é a mais escorregadia do kernel: o `measurementValue` de
 * `shared/domain` recebe o número **como a fonte o escreve** — `"18.4"` para
 * 18,4% de presença — e usa `Percentage.fromPercent`. Mas `Measurement.toJSON()`
 * grava a **fração**, `"0.184"`, porque é assim que o banco guarda percentual.
 * Reusar aquele construtor aqui divide por 100 uma segunda vez, e 18,4% volta
 * como 0,184%.
 *
 * O número continua plausível — é o que torna esse defeito caro. Um critério de
 * assiduidade leria 0,184% e apontaria ausência onde há presença, com
 * procedência completa e limiar correto ao lado.
 *
 * `Money` volta com a moeda que ela gravou, e não com a do contexto: assumir a
 * moeda do contexto de leitura é como um valor em dólar passa a ser lido como
 * real sem nada quebrar.
 */
function fromCanonical(unit: Unit, raw: string, currency: Currency | null): MeasurementValue {
  switch (unit) {
    case 'MONEY':
      if (currency === null) {
        throw new Error(`a MONEY measurement requires a currency; none was stored for ${raw}`);
      }
      return Money.of(raw, currency);
    case 'PERCENT':
      return Percentage.fromFraction(raw);
    case 'RATIO':
    case 'X_TIMES':
      return Ratio.of(raw);
    case 'COUNT':
    case 'YEARS':
      return new Decimal(raw);
  }
}
