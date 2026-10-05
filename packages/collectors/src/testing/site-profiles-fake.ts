import { DEFAULT_TIMEOUT_MS, type SiteProfile, type SiteProfiles } from '../sites';

/**
 * Fontes fictícias para teste — uma por modo de autenticação.
 *
 * A tabela padrão (`DEFAULT_SITE_PROFILES`) nasce vazia, e um teste que
 * dependesse dela quebraria no dia em que a primeira fonte real entrasse. Os
 * testes declaram as fontes de que precisam, e o nome deixa claro que não são
 * reais.
 */
const base = {
  timeoutMs: DEFAULT_TIMEOUT_MS,
  minIntervalMs: 1_000,
  accept: { json: 'application/json', text: 'text/html,*/*' },
  browser: false,
} as const satisfies Partial<SiteProfile>;

export const FAKE_SITE_PROFILES = {
  'fonte-aberta': {
    ...base,
    id: 'fonte-aberta',
    baseUrl: 'https://aberta.exemplo.test',
    origin: 'https://aberta.exemplo.test',
    auth: 'NONE',
  },
  'fonte-chave': {
    ...base,
    id: 'fonte-chave',
    baseUrl: 'https://api.chave.exemplo.test',
    origin: 'https://chave.exemplo.test',
    auth: 'API_KEY',
    apiKeyHeader: 'chave-api-dados',
  },
  'fonte-token': {
    ...base,
    id: 'fonte-token',
    baseUrl: 'https://api.token.exemplo.test',
    origin: 'https://token.exemplo.test',
    auth: 'BEARER',
  },
  'fonte-cookie': {
    ...base,
    id: 'fonte-cookie',
    baseUrl: 'https://cookie.exemplo.test',
    origin: 'https://cookie.exemplo.test',
    auth: 'COOKIE',
    xsrfDoubleSubmit: true,
    minIntervalMs: 2_000,
    browser: { secFetchSite: 'same-origin' },
    headers: { 'x-requested-with': 'XMLHttpRequest' },
  },
} as const satisfies SiteProfiles;
