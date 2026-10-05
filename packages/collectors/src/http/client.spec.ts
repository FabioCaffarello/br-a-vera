import { describe, expect, it, vi } from 'vitest';

import { SiteConfigError, SourceHttpError } from '../errors';
import { FAKE_SITE_PROFILES } from '../testing/site-profiles-fake';

import { HttpClient, type FetchLike } from './client';
import { CredentialStore } from './credentials';

/**
 * O transporte, contra fontes fictícias. Nenhum teste aqui toca a rede:
 * `fetchImpl` é injetado.
 */

function jsonResponse(value: unknown, init: ResponseInit = {}): Response {
  return new Response(JSON.stringify(value), {
    status: 200,
    ...init,
    headers: { 'content-type': 'application/json', ...init.headers },
  });
}

function clientWith(fetchImpl: FetchLike, credentials = new CredentialStore()) {
  return new HttpClient({ profiles: FAKE_SITE_PROFILES, credentials, fetchImpl });
}

function headersOf(fetchImpl: ReturnType<typeof vi.fn>, call = 0): Record<string, string> {
  return fetchImpl.mock.calls[call]?.[1]?.headers as Record<string, string>;
}

/** Captura o erro tipado. `rejects.toThrow` não dá acesso aos campos. */
async function httpErrorFrom(promise: Promise<unknown>): Promise<SourceHttpError> {
  try {
    await promise;
  } catch (error) {
    return error as SourceHttpError;
  }

  throw new Error('esperava SourceHttpError, mas a chamada resolveu.');
}

describe('HttpClient — perfis', () => {
  it('site sem perfil é erro de configuração, e diz quais existem', () => {
    const client = clientWith(vi.fn<FetchLike>());

    expect(() => client.profile('inexistente')).toThrow(SiteConfigError);
    expect(() => client.profile('inexistente')).toThrow(/fonte-aberta/);
  });

  it('expõe a tabela de perfis que recebeu', () => {
    expect(clientWith(vi.fn<FetchLike>()).profiles()).toBe(FAKE_SITE_PROFILES);
  });
});

describe('HttpClient — resposta', () => {
  it('devolve o JSON já decodificado', async () => {
    const fetchImpl = vi.fn<FetchLike>().mockResolvedValue(jsonResponse({ ok: true }));

    await expect(
      clientWith(fetchImpl).send('fonte-aberta', { method: 'GET', path: '/registros' }),
    ).resolves.toEqual({ ok: true });

    expect(fetchImpl).toHaveBeenCalledWith(
      new URL('https://aberta.exemplo.test/registros'),
      expect.objectContaining({ method: 'GET' }),
    );
  });

  it('devolve null em 2xx com corpo vazio', async () => {
    // `JSON.parse('')` lançaria.
    const fetchImpl = vi.fn<FetchLike>().mockResolvedValue(new Response('', { status: 200 }));

    await expect(
      clientWith(fetchImpl).send('fonte-aberta', { method: 'GET', path: '/vazio' }),
    ).resolves.toBeNull();
  });

  it('devolve texto cru quando o coletor pede', async () => {
    const fetchImpl = vi
      .fn<FetchLike>()
      .mockResolvedValue(new Response('<html>', { headers: { 'content-type': 'text/html' } }));

    await expect(
      clientWith(fetchImpl).send('fonte-aberta', {
        method: 'GET',
        path: '/pagina',
        responseType: 'text',
      }),
    ).resolves.toBe('<html>');

    expect(headersOf(fetchImpl)['accept']).toBe('text/html,*/*');
  });

  it('envia corpo JSON em POST', async () => {
    const fetchImpl = vi.fn<FetchLike>().mockResolvedValue(jsonResponse({ ok: true }));

    await clientWith(fetchImpl).send('fonte-aberta', {
      method: 'POST',
      path: '/busca',
      body: { termo: 'orçamento' },
    });

    expect(fetchImpl).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({
        method: 'POST',
        body: JSON.stringify({ termo: 'orçamento' }),
      }),
    );
    expect(headersOf(fetchImpl)['content-type']).toBe('application/json');
  });

  it('serializa a query e omite o que é vazio', async () => {
    const fetchImpl = vi.fn<FetchLike>().mockResolvedValue(jsonResponse({ ok: true }));

    await clientWith(fetchImpl).send('fonte-aberta', {
      method: 'GET',
      path: '/registros',
      query: { tipo: 'PL:2024', limite: 5, vazio: undefined },
    });

    expect(fetchImpl).toHaveBeenCalledWith(
      new URL('https://aberta.exemplo.test/registros?tipo=PL%3A2024&limite=5'),
      expect.anything(),
    );
  });
});

describe('HttpClient — credencial por site', () => {
  it('cada fonte recebe só a sua credencial', async () => {
    // Uma `Response` nova por chamada: o corpo só pode ser lido uma vez.
    const fetchImpl = vi.fn<FetchLike>(() => Promise.resolve(jsonResponse({ ok: true })));
    const credentials = new CredentialStore();
    credentials.setApiKey('fonte-chave', 'chave');
    credentials.setBearerToken('fonte-token', 'token');

    const client = clientWith(fetchImpl, credentials);
    await client.send('fonte-chave', { method: 'GET', path: '/a' });
    await client.send('fonte-aberta', { method: 'GET', path: '/b' });

    expect(headersOf(fetchImpl, 0)).toMatchObject({
      origin: 'https://chave.exemplo.test',
      'chave-api-dados': 'chave',
    });
    expect(headersOf(fetchImpl, 0)['authorization']).toBeUndefined();

    const aberta = headersOf(fetchImpl, 1);
    expect(aberta['chave-api-dados']).toBeUndefined();
    expect(aberta['authorization']).toBeUndefined();
  });

  it('o site de cookie leva cookie, XSRF e headers de navegador', async () => {
    const fetchImpl = vi.fn<FetchLike>().mockResolvedValue(jsonResponse({ ok: true }));
    const credentials = new CredentialStore();
    credentials.setCookieHeader('fonte-cookie', 'sid=abc; XSRF-TOKEN=xyz');

    await clientWith(fetchImpl, credentials).send('fonte-cookie', {
      method: 'GET',
      path: '/api/me',
    });

    const headers = headersOf(fetchImpl);
    expect(headers).toMatchObject({
      origin: 'https://cookie.exemplo.test',
      cookie: 'sid=abc; XSRF-TOKEN=xyz',
      'X-XSRF-TOKEN': 'xyz',
      'x-requested-with': 'XMLHttpRequest',
      'sec-fetch-site': 'same-origin',
    });
    expect(headers['user-agent']).toContain('Chrome');
  });
});

describe('HttpClient — cookies de sessão', () => {
  it('captura Set-Cookie e reenvia na chamada seguinte ao mesmo site', async () => {
    const fetchImpl = vi
      .fn<FetchLike>()
      .mockResolvedValueOnce(
        jsonResponse({ ok: true }, { headers: { 'set-cookie': 'sessao=abc123; Path=/; HttpOnly' } }),
      )
      .mockResolvedValueOnce(jsonResponse({ ok: true }));

    const client = clientWith(fetchImpl);
    await client.send('fonte-cookie', { method: 'GET', path: '/a' });
    await client.send('fonte-cookie', { method: 'GET', path: '/b' });

    expect(client.credentials.status('fonte-cookie').sessionCookieNames).toEqual(['sessao']);
    expect(headersOf(fetchImpl, 1)['cookie']).toBe('sessao=abc123');
  });

  it('o cookie de um site não vaza para outro', async () => {
    const fetchImpl = vi
      .fn<FetchLike>()
      .mockResolvedValueOnce(jsonResponse({ ok: true }, { headers: { 'set-cookie': 'sessao=x' } }))
      .mockResolvedValueOnce(jsonResponse({ ok: true }));

    const client = clientWith(fetchImpl);
    await client.send('fonte-cookie', { method: 'GET', path: '/a' });
    await client.send('fonte-aberta', { method: 'GET', path: '/b' });

    expect(headersOf(fetchImpl, 1)['cookie']).toBeUndefined();
  });

  it('guarda Set-Cookie mesmo quando a resposta é erro', async () => {
    // Há fontes que renovam sessão em respostas de erro também. Descartar o
    // cookie faz a retentativa falhar exatamente igual, sem pista do motivo.
    const fetchImpl = vi
      .fn<FetchLike>()
      .mockResolvedValue(
        new Response('nope', { status: 401, headers: { 'set-cookie': 'sessao=novo' } }),
      );

    const client = clientWith(fetchImpl);
    await expect(client.send('fonte-cookie', { method: 'GET', path: '/a' })).rejects.toThrow(
      SourceHttpError,
    );

    expect(client.credentials.sessionCookies('fonte-cookie').toCookieHeader()).toBe('sessao=novo');
  });
});

describe('HttpClient — falhas', () => {
  it('status fora de 2xx vira SourceHttpError com status e URL', async () => {
    const fetchImpl = vi.fn<FetchLike>().mockResolvedValue(new Response('nope', { status: 401 }));

    const error = await httpErrorFrom(
      clientWith(fetchImpl).send('fonte-aberta', { method: 'GET', path: '/registros' }),
    );

    expect(error).toBeInstanceOf(SourceHttpError);
    expect(error.status).toBe(401);
    expect(error.message).toMatch(/fonte-aberta.*HTTP 401.*registros/);
  });

  it('429 é nomeado como rate limit', async () => {
    const fetchImpl = vi.fn<FetchLike>().mockResolvedValue(new Response('slow down', { status: 429 }));

    await expect(
      clientWith(fetchImpl).send('fonte-aberta', { method: 'GET', path: '/registros' }),
    ).rejects.toThrow(/rate limit/);
  });

  it('o corpo do erro sai redigido', async () => {
    // Esta mensagem vira log e snapshot CONTRACT_ERROR.
    const fetchImpl = vi
      .fn<FetchLike>()
      .mockResolvedValue(new Response('sessão de fulano@example.com expirada', { status: 403 }));

    const error = await httpErrorFrom(
      clientWith(fetchImpl).send('fonte-aberta', { method: 'GET', path: '/registros' }),
    );

    expect(error.message).toContain('[EMAIL_REDACTED]');
    expect(error.message).not.toContain('fulano@example.com');
    expect(error.responseBody).not.toContain('fulano@example.com');
  });

  it('JSON inválido em 2xx vira erro, não corpo silencioso', async () => {
    const fetchImpl = vi.fn<FetchLike>().mockResolvedValue(new Response('not json'));

    await expect(
      clientWith(fetchImpl).send('fonte-aberta', { method: 'GET', path: '/registros' }),
    ).rejects.toThrow(/JSON inválido/);
  });

  it('timeout aborta e diz quanto esperou', async () => {
    const fetchImpl: FetchLike = vi.fn((_input, init) => {
      return new Promise<Response>((_resolve, reject) => {
        init?.signal?.addEventListener('abort', () => {
          reject(new DOMException('Aborted', 'AbortError'));
        });
      });
    });

    await expect(
      clientWith(fetchImpl).send('fonte-aberta', { method: 'GET', path: '/lento' }, { timeoutMs: 1 }),
    ).rejects.toThrow(/expirou em 1ms/);
  });

  it('falha de rede vira SourceHttpError com a causa preservada', async () => {
    const cause = new Error('ECONNREFUSED');
    const fetchImpl = vi.fn<FetchLike>().mockRejectedValue(cause);

    const error = await httpErrorFrom(
      clientWith(fetchImpl).send('fonte-aberta', { method: 'GET', path: '/registros' }),
    );

    expect(error).toBeInstanceOf(SourceHttpError);
    expect(error.cause).toBe(cause);
  });
});
