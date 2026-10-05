/**
 * Cookies: o que o navegador faria por nós e aqui é feito à mão.
 */

/**
 * User-Agent de navegador.
 *
 * Há fontes que respondem diferente — ou não respondem — a um cliente que se
 * anuncia como script. Não é disfarce por esporte: é o que faz o mesmo endpoint
 * devolver o mesmo corpo que a tela do usuário recebe.
 */
export const BROWSER_USER_AGENT =
  'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 ' +
  '(KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';

export function parseCookiePairs(cookieHeader: string): Record<string, string> {
  const pairs: Record<string, string> = {};

  for (const segment of cookieHeader.split(';')) {
    const separator = segment.indexOf('=');
    if (separator <= 0) continue;

    const name = segment.slice(0, separator).trim();
    if (name.length > 0) {
      pairs[name] = segment.slice(separator + 1).trim();
    }
  }

  return pairs;
}

const XSRF_COOKIE_NAMES = ['XSRF-TOKEN', 'xsrf-token', 'X-XSRF-TOKEN', 'csrf-token', '_csrf'];

/**
 * Extrai o token XSRF do cookie e o devolve como header.
 *
 * Para fontes que validam double-submit: o mesmo valor precisa chegar no cookie
 * **e** no header. Sem isso, requisição autenticada volta 419. Ligado por
 * `SiteProfile.xsrfDoubleSubmit`.
 */
export function xsrfHeaderFromCookie(cookieHeader: string): Record<string, string> {
  const pairs = parseCookiePairs(cookieHeader);

  const named = XSRF_COOKIE_NAMES.map((name) => pairs[name]).find(
    (value) => value !== undefined && value.length > 0,
  );

  if (named !== undefined) return { 'X-XSRF-TOKEN': decodeIfPossible(named) };

  // Fallback por nome parecido: fontes trocam o nome do cookie sem aviso.
  for (const [name, value] of Object.entries(pairs)) {
    const lower = name.toLowerCase();
    if (value.length > 0 && (lower.includes('xsrf') || lower === 'csrf')) {
      return { 'X-XSRF-TOKEN': decodeIfPossible(value) };
    }
  }

  return {};
}

function decodeIfPossible(value: string): string {
  try {
    return decodeURIComponent(value);
  } catch {
    return value;
  }
}

/**
 * Lê os `Set-Cookie` de uma resposta.
 *
 * `Headers.getSetCookie()` é o caminho correto e existe no Node 20+; o fallback
 * cobre implementações de `fetch` que juntam tudo num header só — e aí a vírgula
 * do `Expires=Wed, 01 Jan` obriga a separar por vírgula **seguida de** `nome=`.
 */
export function extractSetCookieHeaders(headers: Headers): string[] {
  const withGetSetCookie = headers as Headers & { getSetCookie?: () => string[] };
  const viaApi = withGetSetCookie.getSetCookie?.();

  if (viaApi !== undefined && viaApi.length > 0) return viaApi;

  const combined = headers.get('set-cookie');
  if (combined === null) return [];

  return combined.split(/,(?=\s*[^;,]+=)/).map((value) => value.trim());
}

/** Cookies de sessão acumulados ao longo das respostas. */
export class CookieJar {
  private readonly cookies = new Map<string, string>();

  /** Absorve um header `Cookie` inteiro. Devolve os nomes vistos. */
  setFromCookieHeader(cookieHeader: string): string[] {
    const pairs = parseCookiePairs(cookieHeader);

    for (const [name, value] of Object.entries(pairs)) {
      this.cookies.set(name, value);
    }

    return Object.keys(pairs);
  }

  /**
   * Absorve os `Set-Cookie` de uma resposta. Devolve os nomes vistos.
   *
   * Valor vazio ou `Max-Age=0` é o servidor **apagando** o cookie. Tratar como
   * escrita deixaria uma sessão morta no jar, e a próxima requisição iria com
   * ela — falhando por um motivo que não aparece em lugar nenhum.
   */
  storeSetCookieHeaders(setCookieHeaders: readonly string[]): string[] {
    const names: string[] = [];

    for (const header of setCookieHeaders) {
      const [pair = '', ...attributes] = header.split(';');
      const separator = pair.indexOf('=');
      if (separator <= 0) continue;

      const name = pair.slice(0, separator).trim();
      const value = pair.slice(separator + 1).trim();
      if (name.length === 0) continue;

      const isDeletion =
        value.length === 0 ||
        attributes.some((attribute) => /^max-age=0$/i.test(attribute.trim()));

      if (isDeletion) {
        this.cookies.delete(name);
      } else {
        this.cookies.set(name, value);
      }

      names.push(name);
    }

    return names;
  }

  /** Header `Cookie` para a próxima requisição. Vazio quando não há nada. */
  toCookieHeader(): string {
    return [...this.cookies.entries()].map(([name, value]) => `${name}=${value}`).join('; ');
  }

  names(): string[] {
    return [...this.cookies.keys()].sort();
  }

  get size(): number {
    return this.cookies.size;
  }

  clear(): void {
    this.cookies.clear();
  }
}
