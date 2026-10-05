import { describe, expect, it } from 'vitest';

import { appendQueryParams, buildQueryString } from './query';

describe('buildQueryString', () => {
  it('serializa primitivos', () => {
    expect(buildQueryString({ code: 'SP', limit: 5, formatted: true })).toBe(
      'code=SP&limit=5&formatted=true',
    );
  });

  it('lista vira valor separado por vírgula', () => {
    // A convenção é vírgula, e não a forma repetida `?codes=a&codes=b`.
    expect(buildQueryString({ codes: ['SP', 'RJ'] })).toBe('codes=SP%2CRJ');
  });

  it.each([
    ['undefined', undefined],
    ['null', null],
    ['string vazia', ''],
  ])('omite %s', (_name, value) => {
    // `?period=` faz a API responder 400 em algumas rotas e devolver o dataset
    // inteiro em outras. Omitir é o único comportamento consistente.
    expect(buildQueryString({ code: 'SP', period: value })).toBe('code=SP');
  });

  it('omite a chave quando a lista fica vazia depois do filtro', () => {
    expect(buildQueryString({ codes: ['', ''] })).toBe('');
  });

  it('sem parâmetros devolve string vazia', () => {
    expect(buildQueryString()).toBe('');
    expect(buildQueryString({})).toBe('');
  });

  it('escapa o que precisa ser escapado', () => {
    expect(buildQueryString({ tipo: 'gabinete:SP' })).toBe('tipo=gabinete%3ASP');
  });
});

describe('appendQueryParams', () => {
  it('acrescenta na URL', () => {
    const url = new URL('https://fonte.example.test/api/despesas');
    appendQueryParams(url, { period: '5y' });

    expect(url.toString()).toBe('https://fonte.example.test/api/despesas?period=5y');
  });

  it('sobrescreve chave que já existia na URL', () => {
    const url = new URL('https://fonte.example.test/api/despesas?period=1y');
    appendQueryParams(url, { period: '5y' });

    expect(url.searchParams.getAll('period')).toEqual(['5y']);
  });

  it('sem parâmetros não toca na URL', () => {
    const url = new URL('https://fonte.example.test/api/despesas?a=1');
    appendQueryParams(url);

    expect(url.toString()).toBe('https://fonte.example.test/api/despesas?a=1');
  });
});
