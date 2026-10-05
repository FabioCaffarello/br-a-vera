import type { Token, TokenTypes } from './token';

/**
 * `singleton` — uma instância por container, memoizada.
 * `transient` — uma instância por resolução.
 */
export type Scope = 'singleton' | 'transient';

export type Disposer<T> = (instance: T) => void | Promise<void>;

interface Common<T> {
  readonly provide: Token<T>;
  readonly scope?: Scope;
  /** Chamado por `container.dispose()`, na ordem inversa da criação. */
  readonly dispose?: Disposer<T>;
}

export interface ValueProvider<T> extends Common<T> {
  readonly useValue: T;
}

export interface FactoryProvider<T> extends Common<T> {
  readonly useFactory: (...deps: never[]) => T;
  readonly inject: readonly Token<unknown>[];
}

export interface ClassProvider<T> extends Common<T> {
  readonly useClass: new (...deps: never[]) => T;
  readonly inject: readonly Token<unknown>[];
}

/** Alias: resolve para outro token, sem criar instância nova. */
export interface ExistingProvider<T> extends Common<T> {
  readonly useExisting: Token<T>;
}

export type Provider<T = unknown> =
  | ValueProvider<T>
  | FactoryProvider<T>
  | ClassProvider<T>
  | ExistingProvider<T>;

/**
 * Provider com o tipo apagado, para listas heterogêneas.
 *
 * `Provider<T>` é covariante no valor produzido e contravariante em `dispose`,
 * então não existe supertipo natural. Este é o único `any` do container, e ele
 * fica confinado à fronteira das listas — cada provider individual continua
 * tipado na declaração.
 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type AnyProvider = Provider<any>;

export function isValueProvider<T>(provider: Provider<T>): provider is ValueProvider<T> {
  return 'useValue' in provider;
}

export function isFactoryProvider<T>(
  provider: Provider<T>,
): provider is FactoryProvider<T> {
  return 'useFactory' in provider;
}

export function isClassProvider<T>(provider: Provider<T>): provider is ClassProvider<T> {
  return 'useClass' in provider;
}

export function isExistingProvider<T>(
  provider: Provider<T>,
): provider is ExistingProvider<T> {
  return 'useExisting' in provider;
}

/* -------------------------------------------------------------------------- */
/* Helpers de declaração — existem pela inferência                             */
/* -------------------------------------------------------------------------- */

export function provideValue<T>(
  provide: Token<T>,
  useValue: T,
  options: { dispose?: Disposer<T> } = {},
): Provider<T> {
  return { provide, useValue, ...options } as Provider<T>;
}

/**
 * Declara uma fábrica com as dependências inferidas.
 *
 * Os parâmetros de `factory` são tipados a partir de `inject`: trocar a ordem
 * ou o token vira erro de compilação, não bug em runtime.
 */
export function provideFactory<T, const D extends readonly Token<unknown>[]>(
  provide: Token<T>,
  inject: D,
  useFactory: (...deps: TokenTypes<D>) => T,
  options: { scope?: Scope; dispose?: Disposer<T> } = {},
): Provider<T> {
  return { provide, inject, useFactory, ...options } as unknown as Provider<T>;
}

export function provideClass<T, const D extends readonly Token<unknown>[]>(
  provide: Token<T>,
  inject: D,
  useClass: new (...deps: TokenTypes<D>) => T,
  options: { scope?: Scope; dispose?: Disposer<T> } = {},
): Provider<T> {
  return { provide, inject, useClass, ...options } as unknown as Provider<T>;
}

export function provideExisting<T>(provide: Token<T>, useExisting: Token<T>): Provider<T> {
  return { provide, useExisting } as Provider<T>;
}
