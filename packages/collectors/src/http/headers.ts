import type { SiteProfile } from '../sites';

import { BROWSER_USER_AGENT, xsrfHeaderFromCookie } from './cookies';
import type { CredentialStore } from './credentials';

export type Headers = Record<string, string>;

export interface BuildHeadersInput {
  readonly profile: SiteProfile;
  readonly credentials: CredentialStore;
  readonly responseType: 'json' | 'text';
  readonly hasBody: boolean;
  /** Headers globais do cliente. */
  readonly extraHeaders?: Readonly<Headers>;
  /** Headers do próprio coletor. Vencem os do perfil e os globais. */
  readonly overrides?: Readonly<Headers>;
}

const ACCEPT_LANGUAGE = 'pt-BR,pt;q=0.9,en-US;q=0.8,en;q=0.7';

const DEFAULT_API_KEY_HEADER = 'x-api-key';

/**
 * Monta os headers de uma requisição a partir do perfil do site.
 *
 * É pura de propósito: entra perfil e credencial, sai um objeto — testável sem
 * construir o cliente, autenticar e espiar o `fetch`.
 *
 * Precedência, do mais fraco ao mais forte:
 * base do perfil → headers fixos do site → headers globais → headers do coletor.
 * Credencial e disfarce de navegador entram **por último e só se ausentes**, de
 * modo que um override explícito sempre vence.
 */
export function buildRequestHeaders(input: BuildHeadersInput): Headers {
  const { profile, credentials } = input;

  const headers: Headers = {
    accept: profile.accept[input.responseType],
    'accept-language': ACCEPT_LANGUAGE,
    origin: profile.origin,
    referer: `${profile.origin}/`,
    ...profile.headers,
    ...input.extraHeaders,
    ...input.overrides,
  };

  if (input.hasBody) {
    setIfAbsent(headers, 'content-type', 'application/json');
  }

  if (profile.browser !== false) {
    setIfAbsent(headers, 'user-agent', BROWSER_USER_AGENT);
    setIfAbsent(headers, 'sec-fetch-dest', 'empty');
    setIfAbsent(headers, 'sec-fetch-mode', 'cors');
    setIfAbsent(headers, 'sec-fetch-site', profile.browser.secFetchSite);
  }

  applyCredential(headers, profile, credentials);

  return headers;
}

/**
 * Aplica **uma** credencial: a que o host aceita, e só a deste site.
 *
 * O `switch` é exaustivo de propósito. Um modo de autenticação novo sem
 * tratamento aqui vira erro de compilação, e não uma requisição que sai sem
 * credencial e volta 401 em produção.
 */
function applyCredential(
  headers: Headers,
  profile: SiteProfile,
  credentials: CredentialStore,
): void {
  switch (profile.auth) {
    case 'NONE':
      return;

    case 'BEARER': {
      const token = credentials.getBearerToken(profile.id);
      if (token !== undefined) {
        setIfAbsent(headers, 'authorization', `Bearer ${token}`);
      }
      return;
    }

    case 'API_KEY': {
      const key = credentials.getApiKey(profile.id);
      if (key !== undefined) {
        setIfAbsent(headers, profile.apiKeyHeader ?? DEFAULT_API_KEY_HEADER, key);
      }
      return;
    }

    case 'COOKIE': {
      if (hasHeader(headers, 'cookie')) return;

      const fixed = credentials.getCookieHeader(profile.id);
      const cookie = fixed ?? credentials.sessionCookies(profile.id).toCookieHeader();
      if (cookie.length === 0) return;

      headers['cookie'] = cookie;
      if (profile.xsrfDoubleSubmit === true) {
        Object.assign(headers, xsrfHeaderFromCookie(cookie));
      }
      return;
    }
  }
}

/** Comparação sem diferenciar maiúsculas: header HTTP é case-insensitive. */
function hasHeader(headers: Headers, name: string): boolean {
  const lower = name.toLowerCase();
  return Object.keys(headers).some((key) => key.toLowerCase() === lower);
}

function setIfAbsent(headers: Headers, name: string, value: string): void {
  if (!hasHeader(headers, name)) {
    headers[name] = value;
  }
}
