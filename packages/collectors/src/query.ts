export type QueryPrimitive = string | number | boolean;
export type QueryValue = QueryPrimitive | readonly QueryPrimitive[] | null | undefined;
export type QueryParams = Readonly<Record<string, QueryValue>>;

/**
 * Serializa parâmetros de query.
 *
 * Duas convenções, herdadas de fontes reais:
 *
 * - **Lista vira lista separada por vírgula**, não `?k=a&k=b`. Uma fonte que
 *   exija a forma repetida pede uma opção no `RequestSpec` — não uma troca
 *   silenciosa do padrão.
 * - **`undefined`, `null` e string vazia somem.** Enviar `?period=` faz a API
 *   responder 400 em algumas rotas e devolver o dataset inteiro em outras;
 *   omitir é o único comportamento consistente.
 */
export function buildQueryString(params: QueryParams = {}): string {
  const searchParams = new URLSearchParams();

  for (const [key, value] of Object.entries(params)) {
    if (value === undefined || value === null || value === '') {
      continue;
    }

    if (Array.isArray(value)) {
      const normalized = (value as readonly QueryPrimitive[])
        .filter((item) => item !== '')
        .map((item) => String(item));

      if (normalized.length > 0) {
        searchParams.set(key, normalized.join(','));
      }

      continue;
    }

    searchParams.set(key, String(value));
  }

  return searchParams.toString();
}

export function appendQueryParams(url: URL, params: QueryParams = {}): void {
  const queryString = buildQueryString(params);

  if (queryString.length === 0) {
    return;
  }

  for (const [key, value] of new URLSearchParams(queryString).entries()) {
    url.searchParams.set(key, value);
  }
}
