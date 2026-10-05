import { PayloadContractError, SessionExpiredError } from '@br-a-vera/composition';
import { Entity } from '@br-a-vera/core/shared/domain/entity';
import { InsufficientEvidenceError } from '@br-a-vera/core/shared/domain/errors/insufficient-evidence.error';
import { InvalidArgumentError } from '@br-a-vera/core/shared/domain/errors/invalid-argument.error';
import { NotFoundError } from '@br-a-vera/core/shared/domain/errors/not-found.error';
import {
  EntityValidationError,
  LoadEntityError,
  SearchValidationError,
} from '@br-a-vera/core/shared/domain/validators/validation.error';
import type { ValueObject } from '@br-a-vera/core/shared/domain/value-object';
import { describe, expect, it } from 'vitest';

import { mapError } from './map-error';

class Parlamentar extends Entity {
  get entity_id(): ValueObject {
    return null as unknown as ValueObject;
  }
  toJSON(): unknown {
    return {};
  }
}

describe('mapError', () => {
  it('NotFoundError → 404', () => {
    const mapped = mapError(new NotFoundError('204554', Parlamentar));

    expect(mapped.kind).toBe('NOT_FOUND');
    expect(mapped.httpStatus).toBe(404);
    expect(mapped.message).toContain('Parlamentar Not Found using ID 204554');
  });

  it('EntityValidationError → 422, com os erros por campo', () => {
    const mapped = mapError(new EntityValidationError([{ cpf: ['cpf inválido'] }]));

    expect(mapped.kind).toBe('VALIDATION');
    expect(mapped.httpStatus).toBe(422);
    expect(mapped.fields).toEqual([{ cpf: ['cpf inválido'] }]);
  });

  it.each([
    ['SearchValidationError', new SearchValidationError([{ dir: ['inválido'] }])],
    ['LoadEntityError', new LoadEntityError([{ valor_despesa: ['corrompido'] }])],
  ])('%s também é 422: os três carregam erro por campo', (_name, error) => {
    const mapped = mapError(error);

    expect(mapped.kind).toBe('VALIDATION');
    expect(mapped.httpStatus).toBe(422);
    expect(mapped.fields).toHaveLength(1);
  });

  it('InvalidArgumentError → 400', () => {
    const mapped = mapError(new InvalidArgumentError('período invertido'));

    expect(mapped.kind).toBe('INVALID_ARGUMENT');
    expect(mapped.httpStatus).toBe(400);
  });

  it('InsufficientEvidenceError → 200, com o que falta e o que bloqueia', () => {
    // O ponto da tabela de `mapError`: não saber é resultado, não falha.
    const mapped = mapError(
      new InsufficientEvidenceError({
        subject: 'evolução patrimonial de 204554',
        missing: ['declaração de bens de 2022'],
        blocks: ['comparação entre mandatos'],
      }),
    );

    expect(mapped.kind).toBe('INSUFFICIENT_EVIDENCE');
    expect(mapped.httpStatus).toBe(200);
    expect(mapped.missing).toEqual(['declaração de bens de 2022']);
    expect(mapped.blocks).toEqual(['comparação entre mandatos']);
  });

  it('SessionExpiredError → 401, dizendo quais sites', () => {
    // Não é defeito: é renovar a credencial.
    const mapped = mapError(new SessionExpiredError(['fonte-chave', 'fonte-token']));

    expect(mapped.kind).toBe('SESSION_EXPIRED');
    expect(mapped.httpStatus).toBe(401);
    expect(mapped.message).toContain('fonte-chave, fonte-token');
  });

  it('PayloadContractError → 200, com o snapshot para o banner de drift', () => {
    // A fonte mudou a forma da resposta: o sistema não tem o dado, mas também
    // não está quebrado. O snapshot CONTRACT_ERROR é a prova do que mudou.
    const mapped = mapError(
      new PayloadContractError('teste.fonte-chave.registros', 'campo novo', 'snap-1'),
    );

    expect(mapped.kind).toBe('SOURCE_DRIFT');
    expect(mapped.httpStatus).toBe(200);
    expect(mapped.snapshotId).toBe('snap-1');
  });

  it('erro desconhecido → 500, preservando a mensagem', () => {
    const mapped = mapError(new Error('libsql fora do ar'));

    expect(mapped.kind).toBe('UNEXPECTED');
    expect(mapped.httpStatus).toBe(500);
    expect(mapped.message).toBe('libsql fora do ar');
  });

  it('o que nem é Error vira 500 com a representação em texto', () => {
    expect(mapError('caiu')).toMatchObject({ kind: 'UNEXPECTED', httpStatus: 500, message: 'caiu' });
  });

  it('só SOURCE_DRIFT traz snapshotId', () => {
    expect(mapError(new NotFoundError('x', Parlamentar)).snapshotId).toBeUndefined();
    expect(mapError(new Error('genérico')).snapshotId).toBeUndefined();
  });

  it('só INSUFFICIENT_EVIDENCE traz missing/blocks; os outros vêm vazios', () => {
    for (const error of [
      new NotFoundError('x', Parlamentar),
      new InvalidArgumentError('y'),
      new EntityValidationError([{ z: ['w'] }]),
      new Error('genérico'),
    ]) {
      const mapped = mapError(error);
      expect(mapped.missing).toEqual([]);
      expect(mapped.blocks).toEqual([]);
    }
  });

  it('só VALIDATION traz fields; os outros vêm vazios', () => {
    for (const error of [new NotFoundError('x', Parlamentar), new InvalidArgumentError('y')]) {
      expect(mapError(error).fields).toEqual([]);
    }
  });
});
