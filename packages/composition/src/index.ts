export { Container, ContainerError } from './container/container';
export {
  provideClass,
  provideExisting,
  provideFactory,
  provideValue,
} from './container/provider';
export type { AnyProvider, Disposer, Provider, Scope } from './container/provider';
export { token } from './container/token';
export type { Token } from './container/token';

export { createContainer, disposeContainer, getContainer } from './create-container';
export type { CreateContainerOptions } from './create-container';

export { createHttpClient } from './http';

export { collectorsProviders } from './modules/collectors.providers';
export { sharedProviders } from './modules/shared.providers';
export { fixedClock, systemClock, TOKENS } from './tokens';
export type { Clock } from './tokens';

export {
  DATABASE_URL_ENV,
  DEFAULT_DATABASE_PATH,
  databaseFilePath,
  findRepositoryRoot,
  openAppDatabase,
  resolveDatabaseUrl,
} from './database';

export { APP_NAME, APP_VERSION } from './version';

/**
 * Erros da coleta, reexportados.
 *
 * As bordas precisam deles para traduzir (401 na web, código 2 no CLI), mas
 * `packages/collectors` tem superfície controlada de propósito (ADR-0008): quem
 * a expõe às aplicações é o composition root.
 */
export { PayloadContractError, SessionExpiredError } from '@br-a-vera/collectors/errors';

export { MIGRATIONS_PATH, resolveMigrationsFolder } from './migrations';

export { WORKSPACE_PACKAGES } from './packages';
export type { PackageInfo } from './packages';

export { pendingCheck, runDiagnostics } from './diagnostics/check';
export type {
  CheckReport,
  CheckResult,
  CheckStatus,
  DiagnosticCheck,
  DiagnosticReport,
} from './diagnostics/check';
export {
  appCheck,
  collectorsCheck,
  compareVersions,
  defaultChecks,
  MIN_NODE_VERSION,
} from './diagnostics/checks';
export { databaseCheck } from './diagnostics/database-check';
export { STATUS_LABEL, STATUS_SYMBOL, summaryLine } from './diagnostics/format';

/**
 * Composition root.
 *
 * `apps/cli` e `apps/web` consomem daqui — nenhum dos dois monta dependência
 * por conta própria. Providers por contexto moram em `modules/<ctx>.providers.ts`.
 *
 * Ver docs/plan/README.md.
 */
