import { describe, expect, it } from 'vitest';

import { FAKE_SITE_PROFILES } from '../testing/site-profiles-fake';

import { CredentialStore } from './credentials';
import { buildRequestHeaders, type Headers } from './headers';

type FakeSite = keyof typeof FAKE_SITE_PROFILES;

/**
 * A montagem de headers é pura: dá para verificar cada regra sozinha, sem
 * construir o cliente nem espiar o `fetch`.
 */
function build(
  site: FakeSite,
  overrides: Headers = {},
  credentials = new CredentialStore(),
): Headers {
  return buildRequestHeaders({
    profile: FAKE_SITE_PROFILES[site],
    credentials,
    responseType: 'json',
    hasBody: false,
    overrides,
  });
}

describe('buildRequestHeaders — base', () => {
  it('origin e referer saem do perfil', () => {
    expect(build('fonte-chave')).toMatchObject({
      origin: 'https://chave.exemplo.test',
      referer: 'https://chave.exemplo.test/',
    });
  });

  it('o accept depende do tipo de resposta pedido', () => {
    const common = { credentials: new CredentialStore(), hasBody: false } as const;
    const profile = FAKE_SITE_PROFILES['fonte-aberta'];

    expect(buildRequestHeaders({ ...common, profile, responseType: 'json' })['accept']).toBe(
      'application/json',
    );
    expect(buildRequestHeaders({ ...common, profile, responseType: 'text' })['accept']).toBe(
      'text/html,*/*',
    );
  });

  it('content-type só entra quando há corpo', () => {
    const profile = FAKE_SITE_PROFILES['fonte-aberta'];
    const credentials = new CredentialStore();

    expect(
      buildRequestHeaders({ profile, credentials, responseType: 'json', hasBody: false })[
        'content-type'
      ],
    ).toBeUndefined();
    expect(
      buildRequestHeaders({ profile, credentials, responseType: 'json', hasBody: true })[
        'content-type'
      ],
    ).toBe('application/json');
  });

  it('headers fixos do site entram sozinhos', () => {
    expect(build('fonte-cookie')['x-requested-with']).toBe('XMLHttpRequest');
  });

  it('override do coletor vence o do perfil', () => {
    expect(build('fonte-aberta', { referer: 'https://outro.example/' })['referer']).toBe(
      'https://outro.example/',
    );
  });
});

describe('buildRequestHeaders — disfarce de navegador', () => {
  it('o site com perfil de browser recebe UA e sec-fetch', () => {
    const headers = build('fonte-cookie');

    expect(headers['user-agent']).toContain('Chrome');
    expect(headers['sec-fetch-dest']).toBe('empty');
    expect(headers['sec-fetch-mode']).toBe('cors');
    expect(headers['sec-fetch-site']).toBe('same-origin');
  });

  it.each(['fonte-aberta', 'fonte-chave', 'fonte-token'] as const)('%s não recebe UA', (site) => {
    expect(build(site)['user-agent']).toBeUndefined();
  });
});

describe('buildRequestHeaders — credencial', () => {
  it('BEARER leva o token no authorization', () => {
    const credentials = new CredentialStore();
    credentials.setBearerToken('fonte-token', 't');

    expect(build('fonte-token', {}, credentials)['authorization']).toBe('Bearer t');
  });

  it('API_KEY leva a chave no header declarado pelo perfil', () => {
    const credentials = new CredentialStore();
    credentials.setApiKey('fonte-chave', 'k');

    expect(build('fonte-chave', {}, credentials)['chave-api-dados']).toBe('k');
  });

  it('COOKIE leva o cookie fixo, ou os acumulados das respostas', () => {
    const acumulados = new CredentialStore();
    acumulados.sessionCookies('fonte-cookie').setFromCookieHeader('sessao=abc');
    expect(build('fonte-cookie', {}, acumulados)['cookie']).toBe('sessao=abc');

    const fixo = new CredentialStore();
    fixo.sessionCookies('fonte-cookie').setFromCookieHeader('sessao=abc');
    fixo.setCookieHeader('fonte-cookie', 'sid=fixo');
    expect(build('fonte-cookie', {}, fixo)['cookie']).toBe('sid=fixo');
  });

  it('sem credencial, nenhum header de autenticação é inventado', () => {
    for (const site of ['fonte-token', 'fonte-chave', 'fonte-cookie'] as const) {
      const headers = build(site);
      expect(headers['authorization']).toBeUndefined();
      expect(headers['chave-api-dados']).toBeUndefined();
      expect(headers['cookie']).toBeUndefined();
    }
  });

  it('cada site recebe só a sua credencial', () => {
    // Mandar a credencial de uma fonte para outra é vazamento.
    const credentials = new CredentialStore();
    credentials.setBearerToken('fonte-token', 'token');
    credentials.setApiKey('fonte-chave', 'chave');
    credentials.setCookieHeader('fonte-cookie', 'sid=cookie');

    expect(build('fonte-token', {}, credentials)['authorization']).toBe('Bearer token');
    expect(build('fonte-chave', {}, credentials)['chave-api-dados']).toBe('chave');
    expect(build('fonte-cookie', {}, credentials)['cookie']).toBe('sid=cookie');

    const aberta = build('fonte-aberta', {}, credentials);
    expect(aberta['authorization']).toBeUndefined();
    expect(aberta['chave-api-dados']).toBeUndefined();
    expect(aberta['cookie']).toBeUndefined();
  });

  it('com xsrfDoubleSubmit, o token XSRF do cookie vai também no header', () => {
    const credentials = new CredentialStore();
    credentials.setCookieHeader('fonte-cookie', 'sid=abc; XSRF-TOKEN=xyz');

    expect(build('fonte-cookie', {}, credentials)['X-XSRF-TOKEN']).toBe('xyz');
  });

  it('cookie explícito do coletor não é sobrescrito pela credencial', () => {
    const credentials = new CredentialStore();
    credentials.setCookieHeader('fonte-cookie', 'sid=do-store');

    expect(build('fonte-cookie', { cookie: 'sid=do-coletor' }, credentials)['cookie']).toBe(
      'sid=do-coletor',
    );
  });

  it('a comparação de header ignora maiúsculas', () => {
    // HTTP não diferencia; um `Cookie` explícito precisa bloquear o `cookie`.
    const credentials = new CredentialStore();
    credentials.setCookieHeader('fonte-cookie', 'sid=do-store');

    const headers = build('fonte-cookie', { Cookie: 'sid=do-coletor' }, credentials);
    expect(headers['cookie']).toBeUndefined();
    expect(headers['Cookie']).toBe('sid=do-coletor');
  });
});
