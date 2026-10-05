export { PACKAGE_INFO } from './package-info';
export type { PackageInfo } from './package-info';

export { defineCollector } from './collector';
export type {
  CollectorCost,
  CollectorDefinition,
  CollectorId,
  CollectorScope,
  HttpMethod,
  MetricKeyRef,
  NormalizerId,
  RequestSpec,
} from './collector';

export {
  ALL_COLLECTORS,
  CollectorRegistry,
  createCollectorRegistry,
  SAFE_POST_COLLECTORS,
} from './registry';
export type { AnyCollector } from './registry';

export {
  CollectorError,
  CollectorInputError,
  CollectorNotFoundError,
  DuplicateCollectorError,
  InvalidCollectorError,
  PayloadContractError,
  SessionExpiredError,
  SiteConfigError,
  SourceHttpError,
  WriteMethodBlockedError,
} from './errors';

export {
  DEFAULT_SITE_PROFILES,
  DEFAULT_TIMEOUT_MS,
  loadSiteProfiles,
  siteEnvName,
  TIMEOUT_ENV,
} from './sites';
export type {
  AuthRequirement,
  BrowserHeaderProfile,
  SiteId,
  SiteProfile,
  SiteProfiles,
} from './sites';

export { appendQueryParams, buildQueryString } from './query';
export type { QueryParams, QueryPrimitive, QueryValue } from './query';

export { redactSecrets, REDACTED_MAX_LENGTH } from './redact';

export { HttpClient } from './http/client';
export type { FetchLike, HttpClientOptions, SendOptions } from './http/client';
export { CredentialStore } from './http/credentials';
export type { SiteCredentialStatus } from './http/credentials';
export { BROWSER_USER_AGENT, CookieJar } from './http/cookies';

export { CollectorRunner, DEFAULT_RETRY } from './runner/runner';
export type { CollectionResult, CollectorRunnerDeps, RetryPolicy } from './runner/runner';
export { canonicalJson, requestHash } from './runner/request-hash';
export { realSleep, SiteRateLimiter } from './runner/rate-limiter';
export type { Sleep } from './runner/rate-limiter';
export type {
  CollectorRun,
  ISnapshotSink,
  RunOutcome,
  SnapshotRecord,
  SnapshotRef,
  SnapshotStatus,
} from './runner/snapshot';

/**
 * Barrel da camada de coleta: as formas (`CollectorDefinition`, `RequestSpec`,
 * `SiteProfile`), o registry, o transporte (um `request()` sobre a tabela de
 * perfis, credenciais separadas do cliente) e o runner (cache, rate limit,
 * retry, validação estrita e snapshot).
 *
 * Nenhuma fonte nem coletor concreto ainda: `DEFAULT_SITE_PROFILES` e
 * `ALL_COLLECTORS` nascem vazios.
 *
 * Regra de fronteira: este pacote não importa `@br-a-vera/core` nem `apps/*`.
 * O único contrato com o mundo externo é `ISnapshotSink`, injetado de fora.
 * Ver docs/adr/0008-coletores-como-folha.md.
 */
