import { describe, expect, it } from 'vitest';

import { CredentialStore } from './credentials';

describe('CredentialStore', () => {
  it('começa sem nada', () => {
    expect(new CredentialStore().status('fonte-chave')).toEqual({
      site: 'fonte-chave',
      hasBearerToken: false,
      hasApiKey: false,
      hasCookie: false,
      sessionCookieNames: [],
    });
  });

  it('guarda cada credencial no seu lugar', () => {
    const credentials = new CredentialStore();
    credentials.setBearerToken('fonte-token', 'b');
    credentials.setApiKey('fonte-chave', 'k');
    credentials.setCookieHeader('fonte-cookie', 'sid=c');
    credentials.sessionCookies('fonte-cookie').setFromCookieHeader('sessao=s');

    expect(credentials.status('fonte-token').hasBearerToken).toBe(true);
    expect(credentials.status('fonte-chave').hasApiKey).toBe(true);
    expect(credentials.status('fonte-cookie')).toMatchObject({
      hasCookie: true,
      sessionCookieNames: ['sessao'],
    });
  });

  it('a credencial de um site nunca aparece em outro', () => {
    // Mandar a chave de uma fonte para o host de outra é vazamento.
    const credentials = new CredentialStore();
    credentials.setApiKey('fonte-chave', 'k');

    expect(credentials.getApiKey('fonte-aberta')).toBeUndefined();
    expect(credentials.status('fonte-aberta').hasApiKey).toBe(false);
  });

  it('o token perde o prefixo Bearer', () => {
    // Há quem guarde o header inteiro. Quem monta o header é o cliente; guardar
    // `Bearer Bearer x` daria 401 sem explicação.
    const credentials = new CredentialStore();
    credentials.setBearerToken('fonte-token', 'Bearer  abc ');

    expect(credentials.getBearerToken('fonte-token')).toBe('abc');
  });

  it('limpar um site não mexe nos outros', () => {
    const credentials = new CredentialStore();
    credentials.setBearerToken('fonte-token', 'b');
    credentials.setApiKey('fonte-chave', 'k');

    credentials.clear('fonte-token');

    expect(credentials.getBearerToken('fonte-token')).toBeUndefined();
    expect(credentials.getApiKey('fonte-chave')).toBe('k');
  });

  it('string vazia não conta como credencial presente', () => {
    const credentials = new CredentialStore();
    credentials.setCookieHeader('fonte-cookie', '');

    expect(credentials.status('fonte-cookie').hasCookie).toBe(false);
  });
});
