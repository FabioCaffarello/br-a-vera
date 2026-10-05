import { describe, expect, it } from 'vitest';

import { CollectorFakeBuilder } from './testing/collector-fake-builder';

describe('defineCollector', () => {
  it('valida a entrada antes de qualquer request', () => {
    // O `input` existe para que parâmetro errado falhe aqui, e não vire uma
    // chamada de rede que devolve 400 e queima rate limit.
    const collector = CollectorFakeBuilder.aCollector().build();

    expect(collector.input.safeParse({ subject: '204554' }).success).toBe(true);
    expect(collector.input.safeParse({ subject: '' }).success).toBe(false);
    expect(collector.input.safeParse({}).success).toBe(false);
  });

  it('monta o RequestSpec a partir da entrada tipada', () => {
    const collector = CollectorFakeBuilder.aCollector().build();

    expect(collector.request({ subject: '204554' })).toEqual({
      method: 'GET',
      path: '/api/registros',
      query: { subject: '204554' },
    });
  });

  it('o payload é estrito: campo a mais é quebra de contrato', () => {
    // Se a fonte mudar a resposta, o coletor precisa falhar alto. Um campo
    // ignorado em silêncio vira `undefined`, que vira `NaN`, que vira um número
    // errado num dossiê.
    const collector = CollectorFakeBuilder.aCollector().build();

    expect(collector.payload.safeParse({ total: 10 }).success).toBe(true);
    expect(collector.payload.safeParse({ total: 10, inesperado: true }).success).toBe(false);
  });
});
