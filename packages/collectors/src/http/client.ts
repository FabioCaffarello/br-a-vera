import type { RequestSpec } from '../collector';
import { SiteConfigError, SourceHttpError } from '../errors';
import { appendQueryParams } from '../query';
import { redactSecrets } from '../redact';
import { DEFAULT_SITE_PROFILES, type SiteId, type SiteProfile, type SiteProfiles } from '../sites';

import { extractSetCookieHeaders } from './cookies';
import { CredentialStore } from './credentials';
import { buildRequestHeaders, type Headers as HeaderMap } from './headers';

export type FetchLike = (input: string | URL, init?: RequestInit) => Promise<Response>;

export interface HttpClientOptions {
  readonly profiles?: SiteProfiles;
  readonly credentials?: CredentialStore;
  /** Injetável para teste. Nenhum teste desta suíte toca a rede. */
  readonly fetchImpl?: FetchLike;
  /** Headers aplicados a todo site. */
  readonly extraHeaders?: Readonly<HeaderMap>;
}

export interface SendOptions {
  /** Sobrepõe o timeout do perfil. */
  readonly timeoutMs?: number;
}

/**
 * O cliente HTTP da coleta.
 *
 * **Um** `request()` para todas as fontes. O que difere entre elas — base URL,
 * origin, `accept`, headers de browser, qual credencial mandar — é
 * `SiteProfile`, e a diferença é dado.
 *
 * O cliente não conhece coletor, cache, rate limit nem retry: recebe um
 * `RequestSpec` e devolve o corpo. Cache por `requestHash`, fila serial por site
 * e backoff são do `CollectorRunner`.
 */
export class HttpClient {
  private readonly profileTable: SiteProfiles;
  private readonly fetchImpl: FetchLike;
  private readonly extraHeaders: Readonly<HeaderMap>;

  readonly credentials: CredentialStore;

  constructor(options: HttpClientOptions = {}) {
    this.profileTable = options.profiles ?? DEFAULT_SITE_PROFILES;
    this.credentials = options.credentials ?? new CredentialStore();
    this.fetchImpl = options.fetchImpl ?? fetch;
    this.extraHeaders = options.extraHeaders ?? {};
  }

  /** Os perfis que este cliente conhece, já resolvidos com o ambiente. */
  profiles(): SiteProfiles {
    return this.profileTable;
  }

  profile(site: SiteId): SiteProfile {
    const profile = this.profileTable[site];
    if (profile === undefined) {
      const known = Object.keys(this.profileTable);
      throw new SiteConfigError(
        `Nenhum perfil para o site "${site}". ` +
          `Conhecidos: ${known.length === 0 ? 'nenhum' : known.sort().join(', ')}.`,
      );
    }
    return profile;
  }

  /**
   * Executa um `RequestSpec` contra um site.
   *
   * Devolve o corpo já decodificado: objeto para `responseType: 'json'` (o
   * padrão), string para `'text'`, e `null` quando a resposta é 2xx vazia — que
   * `JSON.parse` trataria como erro.
   */
  async send(site: SiteId, spec: RequestSpec, options: SendOptions = {}): Promise<unknown> {
    const profile = this.profile(site);
    const responseType = spec.responseType ?? 'json';
    const hasBody = spec.method !== 'GET';

    const url = new URL(spec.path, profile.baseUrl);
    appendQueryParams(url, spec.query);

    const controller = new AbortController();
    const timeoutMs = options.timeoutMs ?? profile.timeoutMs;
    const timeout = setTimeout(() => controller.abort(), timeoutMs);

    try {
      const init: RequestInit = {
        method: spec.method,
        headers: buildRequestHeaders({
          profile,
          credentials: this.credentials,
          responseType,
          hasBody,
          extraHeaders: this.extraHeaders,
          overrides: spec.headers,
        }),
        signal: controller.signal,
      };

      if (hasBody) {
        init.body = JSON.stringify(spec.body ?? {});
      }

      const response = await this.fetchImpl(url, init);

      // Antes de qualquer checagem de status: há fontes que renovam sessão em
      // respostas de erro também, e descartar esses cookies faz a retentativa
      // falhar igual.
      this.credentials
        .sessionCookies(site)
        .storeSetCookieHeaders(extractSetCookieHeaders(response.headers));

      const responseText = await response.text();

      if (!response.ok) {
        throw new SourceHttpError(
          httpErrorMessage(site, response.status, url.toString(), responseText),
          {
            status: response.status,
            url: url.toString(),
            responseBody: redactSecrets(responseText),
          },
        );
      }

      if (responseText.trim().length === 0) return null;
      if (responseType === 'text') return responseText;

      try {
        return JSON.parse(responseText) as unknown;
      } catch (error) {
        throw new SourceHttpError(
          `${site} devolveu JSON inválido em ${spec.method} ${url.toString()}.`,
          {
            status: response.status,
            url: url.toString(),
            responseBody: redactSecrets(responseText),
            cause: error,
          },
        );
      }
    } catch (error) {
      if (error instanceof SourceHttpError) throw error;

      if (controller.signal.aborted) {
        throw new SourceHttpError(
          `Requisição a ${site} expirou em ${timeoutMs}ms: ${spec.method} ${url.toString()}.`,
          { url: url.toString(), cause: error },
        );
      }

      throw new SourceHttpError(
        `Requisição a ${site} falhou: ${spec.method} ${url.toString()}.`,
        { url: url.toString(), cause: error },
      );
    } finally {
      clearTimeout(timeout);
    }
  }
}

function httpErrorMessage(site: SiteId, status: number, url: string, responseText: string): string {
  const body = redactSecrets(responseText.trim());
  const preview = body !== undefined && body.length > 0 ? ` Corpo: ${body}` : '';

  if (status === 429) {
    return `${site} aplicou rate limit em ${url}.${preview}`;
  }

  return `${site} devolveu HTTP ${status} em ${url}.${preview}`;
}
