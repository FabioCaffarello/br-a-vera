import type { SiteId } from '../sites';

import { CookieJar } from './cookies';

export interface SiteCredentialStatus {
  readonly site: SiteId;
  readonly hasBearerToken: boolean;
  readonly hasApiKey: boolean;
  readonly hasCookie: boolean;
  readonly sessionCookieNames: readonly string[];
}

interface SiteCredentials {
  bearerToken?: string;
  apiKey?: string;
  cookieHeader?: string;
  readonly sessionCookies: CookieJar;
}

/**
 * As credenciais que a coleta carrega, **por site**.
 *
 * Separado do cliente HTTP de propósito: "quem eu sou" e "como eu chamo" em
 * classes diferentes permitem testar a montagem de uma requisição sem construir
 * o cliente inteiro. O cliente **lê** daqui; quem obtém a credencial — variável
 * de ambiente, arquivo, fluxo de login — **escreve** aqui, sem que um precise
 * conhecer o outro.
 *
 * A credencial é guardada por site, e nunca global: mandar a chave de uma fonte
 * para o host de outra é vazamento.
 */
export class CredentialStore {
  private readonly bySite = new Map<SiteId, SiteCredentials>();

  private entry(site: SiteId): SiteCredentials {
    let entry = this.bySite.get(site);
    if (entry === undefined) {
      entry = { sessionCookies: new CookieJar() };
      this.bySite.set(site, entry);
    }
    return entry;
  }

  /** O prefixo `Bearer ` é removido: quem monta o header é o cliente. */
  setBearerToken(site: SiteId, token: string): void {
    this.entry(site).bearerToken = token.replace(/^Bearer\s+/i, '').trim();
  }

  getBearerToken(site: SiteId): string | undefined {
    return this.bySite.get(site)?.bearerToken;
  }

  setApiKey(site: SiteId, key: string): void {
    this.entry(site).apiKey = key.trim();
  }

  getApiKey(site: SiteId): string | undefined {
    return this.bySite.get(site)?.apiKey;
  }

  /** Cookie fixo, vindo de fora — vence os acumulados das respostas. */
  setCookieHeader(site: SiteId, cookieHeader: string): void {
    this.entry(site).cookieHeader = cookieHeader;
  }

  getCookieHeader(site: SiteId): string | undefined {
    return this.bySite.get(site)?.cookieHeader;
  }

  /** Cookies de sessão acumulados das respostas deste site. */
  sessionCookies(site: SiteId): CookieJar {
    return this.entry(site).sessionCookies;
  }

  clear(site: SiteId): void {
    this.bySite.delete(site);
  }

  /** O que o `doctor` reporta. Nunca o valor da credencial — só se ela existe. */
  status(site: SiteId): SiteCredentialStatus {
    const entry = this.bySite.get(site);
    return {
      site,
      hasBearerToken: isPresent(entry?.bearerToken),
      hasApiKey: isPresent(entry?.apiKey),
      hasCookie: isPresent(entry?.cookieHeader) || (entry?.sessionCookies.size ?? 0) > 0,
      sessionCookieNames: entry?.sessionCookies.names() ?? [],
    };
  }
}

function isPresent(value: string | undefined): boolean {
  return value !== undefined && value.length > 0;
}
