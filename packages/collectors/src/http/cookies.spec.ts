import { describe, expect, it } from 'vitest';

import {
  CookieJar,
  extractSetCookieHeaders,
  parseCookiePairs,
  xsrfHeaderFromCookie,
} from './cookies';

describe('parseCookiePairs', () => {
  it('separa nome e valor, ignorando espaço', () => {
    expect(parseCookiePairs('a=1; b=2')).toEqual({ a: '1', b: '2' });
  });

  it('ignora segmento sem `=` e sem nome', () => {
    expect(parseCookiePairs('a=1; lixo; =2')).toEqual({ a: '1' });
  });

  it('preserva `=` dentro do valor', () => {
    // Base64 termina em `=`. Cortar no primeiro separador quebraria o token.
    expect(parseCookiePairs('token=YWJj==')).toEqual({ token: 'YWJj==' });
  });
});

describe('xsrfHeaderFromCookie', () => {
  it('acha o token pelo nome conhecido', () => {
    expect(xsrfHeaderFromCookie('kc-id-token=abc; XSRF-TOKEN=xyz')).toEqual({
      'X-XSRF-TOKEN': 'xyz',
    });
  });

  it('decodifica o valor', () => {
    expect(xsrfHeaderFromCookie('XSRF-TOKEN=a%2Bb')).toEqual({ 'X-XSRF-TOKEN': 'a+b' });
  });

  it('valor mal codificado passa como veio, sem lançar', () => {
    expect(xsrfHeaderFromCookie('XSRF-TOKEN=100%')).toEqual({ 'X-XSRF-TOKEN': '100%' });
  });

  it('cai no nome parecido quando o conhecido não está lá', () => {
    // Fontes trocam o nome do cookie sem aviso.
    expect(xsrfHeaderFromCookie('meu-xsrf-cookie=abc')).toEqual({ 'X-XSRF-TOKEN': 'abc' });
  });

  it('sem token, devolve vazio em vez de header falso', () => {
    expect(xsrfHeaderFromCookie('kc-id-token=abc')).toEqual({});
  });
});

describe('extractSetCookieHeaders', () => {
  it('usa getSetCookie quando existe', () => {
    const headers = new Headers();
    headers.append('set-cookie', 'a=1; Path=/');
    headers.append('set-cookie', 'b=2; Path=/');

    expect(extractSetCookieHeaders(headers)).toEqual(['a=1; Path=/', 'b=2; Path=/']);
  });

  it('sem Set-Cookie, devolve lista vazia', () => {
    expect(extractSetCookieHeaders(new Headers())).toEqual([]);
  });

  it('separa cookies juntados num header só, sem quebrar na vírgula de Expires', () => {
    // Fallback para implementações de fetch sem `getSetCookie`.
    const headers = {
      get: () => 'a=1; Expires=Wed, 01 Jan 2031 00:00:00 GMT, b=2; Path=/',
    } as unknown as Headers;

    expect(extractSetCookieHeaders(headers)).toEqual([
      'a=1; Expires=Wed, 01 Jan 2031 00:00:00 GMT',
      'b=2; Path=/',
    ]);
  });
});

describe('CookieJar', () => {
  it('absorve um header Cookie inteiro', () => {
    const jar = new CookieJar();

    expect(jar.setFromCookieHeader('a=1; b=2')).toEqual(['a', 'b']);
    expect(jar.toCookieHeader()).toBe('a=1; b=2');
  });

  it('guarda Set-Cookie e ignora os atributos', () => {
    const jar = new CookieJar();
    jar.storeSetCookieHeaders(['sessao=abc123; Path=/; HttpOnly']);

    expect(jar.toCookieHeader()).toBe('sessao=abc123');
  });

  it('valor vazio apaga o cookie', () => {
    // É o servidor encerrando a sessão. Guardar deixaria uma sessão morta no
    // jar, e a requisição seguinte iria com ela.
    const jar = new CookieJar();
    jar.storeSetCookieHeaders(['sessao=abc']);
    jar.storeSetCookieHeaders(['sessao=; Path=/']);

    expect(jar.size).toBe(0);
  });

  it('Max-Age=0 apaga o cookie', () => {
    const jar = new CookieJar();
    jar.storeSetCookieHeaders(['sessao=abc']);
    jar.storeSetCookieHeaders(['sessao=abc; Max-Age=0']);

    expect(jar.size).toBe(0);
  });

  it('o mesmo nome sobrescreve', () => {
    const jar = new CookieJar();
    jar.storeSetCookieHeaders(['s=antigo']);
    jar.storeSetCookieHeaders(['s=novo']);

    expect(jar.toCookieHeader()).toBe('s=novo');
  });

  it('nomes saem ordenados; jar vazio vira header vazio', () => {
    const jar = new CookieJar();
    jar.setFromCookieHeader('z=1; a=2');

    expect(jar.names()).toEqual(['a', 'z']);

    jar.clear();
    expect(jar.toCookieHeader()).toBe('');
  });
});
