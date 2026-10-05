import { describe, expect, it } from 'vitest';

import { Measurement } from '../../../domain/provenance/measurement.vo';
import { Provenance } from '../../../domain/provenance/provenance.vo';
import { ProvenanceRef } from '../../../domain/provenance/provenance-ref.vo';
import { SourceRef } from '../../../domain/provenance/source-ref.vo';
import { Money } from '../../../domain/value-objects/money.vo';
import { Percentage } from '../../../domain/value-objects/percentage.vo';
import { Period } from '../../../domain/value-objects/period.vo';

import { measurementFromJson, measurementToJson } from './measurement-json';

/**
 * O round-trip de cada origem de procedência.
 *
 * ⚠️ **Um round-trip que só exercita uma origem não prova as outras.** Duas
 * vezes a leitura descartou um campo que a escrita gravava — os insumos de um
 * `CALCULATED` e o `recordRef` de um `DECLARED` —, e nas duas `Provenance.of`
 * recusou a medida relida. Nada relia um registro gravado antes da primeira tela
 * que o abriu.
 */

const AS_OF = new Date('2026-03-31T00:00:00.000Z');

function roundTrip(measurement: Measurement): Measurement {
  return measurementFromJson(measurementToJson(measurement));
}

describe('measurementToJson ↔ measurementFromJson', () => {
  it('OBSERVED: volta com o endereço no payload', () => {
    const original = Measurement.of({
      value: Money.of('1234.56', 'BRL'),
      unit: 'MONEY',
      period: Period.month(2026, 3),
      provenance: Provenance.observed({
        sourceRef: SourceRef.of({
          site: 'camara',
          collectorId: 'camara.deputados.despesas',
          snapshotId: 'snap-1',
          pointer: '/dados/0/valorLiquido',
        }),
        asOf: AS_OF,
      }),
    });

    expect(roundTrip(original).equals(original)).toBe(true);
  });

  it('CALCULATED: volta com a fórmula e os insumos', () => {
    const original = Measurement.of({
      value: Percentage.fromPercent('12.5'),
      unit: 'PERCENT',
      period: null,
      provenance: Provenance.calculated({
        formulaId: 'variacao_patrimonial@1',
        inputs: [ProvenanceRef.of('OBSERVED', 'fato-1'), ProvenanceRef.of('OBSERVED', 'fato-2')],
        asOf: AS_OF,
      }),
    });

    expect(roundTrip(original).equals(original)).toBe(true);
  });

  it('DECLARED: volta com o registro em que a pessoa assinou', () => {
    const original = Measurement.of({
      value: Money.of('500000.00', 'BRL'),
      unit: 'MONEY',
      period: null,
      provenance: Provenance.declared({
        recordRef: 'transcricao-7#linha-3',
        rationale: 'transcrito da declaração de bens em PDF, conferido pelo total',
        asOf: AS_OF,
      }),
    });

    const relida = roundTrip(original);

    expect(relida.equals(original)).toBe(true);
    expect(relida.provenance.recordRef).toBe('transcricao-7#linha-3');
  });

  it('um JSON gravado sem `recordRef` ainda é lido, desde que não seja DECLARED', () => {
    const json = JSON.parse(
      measurementToJson(
        Measurement.of({
          value: Percentage.fromPercent('80'),
          unit: 'PERCENT',
          period: null,
          provenance: Provenance.calculated({
            formulaId: 'presenca@1',
            inputs: [ProvenanceRef.of('OBSERVED', 'fato-3')],
            asOf: AS_OF,
          }),
        }),
      ),
    ) as { provenance: Record<string, unknown> };
    delete json.provenance['recordRef'];

    expect(measurementFromJson(JSON.stringify(json)).provenance.recordRef).toBeNull();
  });
});
