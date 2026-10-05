import { SiteConfigError } from './errors';

/**
 * As fontes externas como a coleta as enxerga.
 *
 * Cada fonte é um host com autenticação, origin, `accept` e headers próprios. A
 * diferença entre elas é **dado**: o que seria um ramo no cliente HTTP vira uma
 * linha desta tabela, e existe um `request()` só — em `http/client.ts`.
 * Acrescentar uma fonte é acrescentar um perfil.
 *
 * A tabela padrão nasce **vazia**: nenhuma fonte do domínio foi escolhida ainda.
 * Quem registra uma fonte acrescenta o perfil em `DEFAULT_SITE_PROFILES` e o
 * coletor que a usa em `ALL_COLLECTORS` (`registry.ts`).
 */

/**
 * Identificador de uma fonte: minúsculas, dígitos e hífen. É o segundo segmento
 * do id de todo coletor dela (`vendor.site.nome`), e o registry confere.
 */
export type SiteId = string;

/**
 * Como a fonte autentica.
 *
 * Não é escolha de design nossa: é o que cada host exige. A credencial em si
 * vive no `CredentialStore`, separada do perfil.
 */
export type AuthRequirement = 'NONE' | 'BEARER' | 'API_KEY' | 'COOKIE';

/**
 * Headers que fazem a requisição passar por navegador.
 *
 * Algumas fontes recusam ou degradam a resposta sem eles. `secFetchSite` difere
 * quando o backend mora em subdomínio distinto do frontend — `same-site`, não
 * `same-origin`.
 */
export interface BrowserHeaderProfile {
  readonly secFetchSite: 'same-origin' | 'same-site';
}

export interface SiteProfile {
  readonly id: SiteId;
  /** Host das chamadas. */
  readonly baseUrl: string;
  /** Vai em `Origin` e, por padrão, em `Referer`. Nem sempre igual ao `baseUrl`. */
  readonly origin: string;
  /** Credencial que este host aceita. */
  readonly auth: AuthRequirement;
  /** Em `API_KEY`, o header que leva a chave. `x-api-key` quando omitido. */
  readonly apiKeyHeader?: string;
  /** Em `COOKIE`, repete o token XSRF do cookie no header `X-XSRF-TOKEN`. */
  readonly xsrfDoubleSubmit?: boolean;
  readonly timeoutMs: number;
  /**
   * Intervalo mínimo entre duas requisições ao mesmo site.
   *
   * A fila do runner é serial por site. O valor é conservador de propósito: a
   * fonte é de outra pessoa, e um coletor apressado derruba o acesso de todo
   * mundo — inclusive o nosso.
   */
  readonly minIntervalMs: number;
  /** Header `accept`, por tipo de resposta esperado. */
  readonly accept: { readonly json: string; readonly text: string };
  /** `false` quando o host não exige disfarce de navegador. */
  readonly browser: BrowserHeaderProfile | false;
  /** Headers fixos deste site. */
  readonly headers?: Readonly<Record<string, string>>;
}

export type SiteProfiles = Readonly<Record<SiteId, SiteProfile>>;

export const DEFAULT_TIMEOUT_MS = 30_000;

/**
 * Perfis padrão. Vazio até a primeira fonte do domínio entrar.
 *
 * Cada esquisitice que um perfil vier a carregar — `origin` diferente do host,
 * `accept` frouxo, header fixo — precisa ter sido descoberta contra a fonte real
 * e ficar comentada ao lado. Nenhuma é preferência.
 */
export const DEFAULT_SITE_PROFILES: SiteProfiles = {};

/** Variável de ambiente que sobrepõe o timeout de todos os sites. */
export const TIMEOUT_ENV = 'BRAVERA_HTTP_TIMEOUT_MS';

/**
 * Variável de ambiente que sobrepõe um campo do perfil de um site.
 *
 * `BRAVERA_SITE_<ID>_BASE_URL` e `BRAVERA_SITE_<ID>_ORIGIN`, com o id em
 * maiúsculas e hífen trocado por `_` — `tse-dados` vira `TSE_DADOS`.
 */
export function siteEnvName(site: SiteId, field: 'BASE_URL' | 'ORIGIN'): string {
  return `BRAVERA_SITE_${site.toUpperCase().replace(/-/g, '_')}_${field}`;
}

function readUrl(env: NodeJS.ProcessEnv, name: string, fallback: string): string {
  const configured = env[name]?.trim();
  if (configured === undefined || configured.length === 0) return fallback;

  try {
    new URL(configured);
  } catch {
    throw new SiteConfigError(`${name} não é uma URL válida: "${configured}".`);
  }

  return configured;
}

/**
 * Perfis com as sobreposições de ambiente aplicadas.
 *
 * Só URL e timeout são configuráveis. `accept`, headers de browser e a
 * credencial de cada site **não** são: descrevem o que o host exige, e torná-los
 * ajustáveis convidaria a "resolver" um 403 mexendo em variável de ambiente em
 * vez de entender a mudança na fonte.
 */
export function loadSiteProfiles(
  env: NodeJS.ProcessEnv = process.env,
  profiles: SiteProfiles = DEFAULT_SITE_PROFILES,
): SiteProfiles {
  const timeoutRaw = env[TIMEOUT_ENV]?.trim();
  let timeoutMs: number | undefined;

  if (timeoutRaw !== undefined && timeoutRaw.length > 0) {
    timeoutMs = Number(timeoutRaw);

    if (!Number.isFinite(timeoutMs) || timeoutMs <= 0) {
      throw new SiteConfigError(`${TIMEOUT_ENV} precisa ser um número positivo: "${timeoutRaw}".`);
    }
  }

  const entries = Object.values(profiles).map((base): [SiteId, SiteProfile] => [
    base.id,
    {
      ...base,
      baseUrl: readUrl(env, siteEnvName(base.id, 'BASE_URL'), base.baseUrl),
      origin: readUrl(env, siteEnvName(base.id, 'ORIGIN'), base.origin),
      timeoutMs: timeoutMs ?? base.timeoutMs,
    },
  ]);

  return Object.fromEntries(entries);
}
