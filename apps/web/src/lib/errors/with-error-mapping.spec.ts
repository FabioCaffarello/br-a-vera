import { Entity } from '@br-a-vera/core/shared/domain/entity';
import { InsufficientEvidenceError } from '@br-a-vera/core/shared/domain/errors/insufficient-evidence.error';
import { NotFoundError } from '@br-a-vera/core/shared/domain/errors/not-found.error';
import { EntityValidationError } from '@br-a-vera/core/shared/domain/validators/validation.error';
import type { ValueObject } from '@br-a-vera/core/shared/domain/value-object';
import { describe, expect, it } from 'vitest';

import { orNotFound, withErrorMapping, withRouteErrorMapping } from './with-error-mapping';

class Parlamentar extends Entity {
  get entity_id(): ValueObject {
    return null as unknown as ValueObject;
  }
  toJSON(): unknown {
    return {};
  }
}

describe('withErrorMapping', () => {
  it('sucesso vira status OK com o dado intacto', async () => {
    const action = withErrorMapping(async (id: string) => ({ id, nome: 'Fulana de Tal' }));

    await expect(action('204554')).resolves.toEqual({
      status: 'OK',
      data: { id: '204554', nome: 'Fulana de Tal' },
    });
  });

  it('repassa os argumentos para a ação envolvida', async () => {
    const action = withErrorMapping(async (a: number, b: number) => a + b);
    await expect(action(2, 3)).resolves.toEqual({ status: 'OK', data: 5 });
  });

  it('evidência insuficiente é braço próprio, não erro', async () => {
    const action = withErrorMapping(async () => {
      throw new InsufficientEvidenceError({
        subject: 'evolução patrimonial de 204554',
        missing: ['declaração de bens de 2018'],
        blocks: ['comparação entre mandatos'],
      });
    });

    await expect(action()).resolves.toEqual({
      status: 'INSUFFICIENT_EVIDENCE',
      message: expect.stringContaining('Evidência insuficiente'),
      missing: ['declaração de bens de 2018'],
      blocks: ['comparação entre mandatos'],
    });
  });

  it('erro de validação chega com os campos, para o formulário', async () => {
    const action = withErrorMapping(async () => {
      throw new EntityValidationError([{ cpf: ['cpf inválido'] }]);
    });

    await expect(action()).resolves.toMatchObject({
      status: 'ERROR',
      kind: 'VALIDATION',
      httpStatus: 422,
      fields: [{ cpf: ['cpf inválido'] }],
    });
  });

  it('não lança: todo erro de domínio volta como valor', async () => {
    const action = withErrorMapping(async () => {
      throw new Error('libsql fora do ar');
    });

    await expect(action()).resolves.toMatchObject({ status: 'ERROR', kind: 'UNEXPECTED' });
  });
});

describe('withRouteErrorMapping', () => {
  it('deixa a resposta de sucesso passar sem tocar', async () => {
    const handler = withRouteErrorMapping(async () => Response.json({ ok: true }, { status: 201 }));
    const response = await handler();

    expect(response.status).toBe(201);
    await expect(response.json()).resolves.toEqual({ ok: true });
  });

  it('traduz o erro no código e no corpo', async () => {
    const handler = withRouteErrorMapping(async () => {
      throw new NotFoundError('204554', Parlamentar);
    });
    const response = await handler();

    expect(response.status).toBe(404);
    await expect(response.json()).resolves.toMatchObject({ kind: 'NOT_FOUND', httpStatus: 404 });
  });

  it('evidência insuficiente responde 200 pelo HTTP também', async () => {
    const handler = withRouteErrorMapping(async () => {
      throw new InsufficientEvidenceError({ subject: 'x', missing: ['y'] });
    });
    const response = await handler();

    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toMatchObject({ kind: 'INSUFFICIENT_EVIDENCE' });
  });
});

describe('orNotFound', () => {
  it('devolve o valor quando encontra', async () => {
    await expect(orNotFound(async () => '204554')).resolves.toBe('204554');
  });

  it('NotFoundError vira o sinal de 404 do Next', async () => {
    // `notFound()` sinaliza por exceção; o `digest` é como o App Router a
    // reconhece. Se este teste quebrar numa atualização do Next, é sinal de que
    // o contrato mudou — não de que o mapeamento está errado.
    await expect(orNotFound(async () => {
      throw new NotFoundError('204554', Parlamentar);
    })).rejects.toMatchObject({ digest: expect.stringContaining('NEXT_HTTP_ERROR_FALLBACK') });
  });

  it('erro que não é NotFoundError passa direto', async () => {
    await expect(
      orNotFound(async () => {
        throw new Error('libsql fora do ar');
      }),
    ).rejects.toThrow('libsql fora do ar');
  });
});
