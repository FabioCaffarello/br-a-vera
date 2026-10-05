import type { AnyProvider } from './provider';
import {
  isClassProvider,
  isExistingProvider,
  isFactoryProvider,
  isValueProvider,
} from './provider';
import type { Token } from './token';

export class ContainerError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'ContainerError';
  }
}

interface Registration {
  provider: AnyProvider;
  dispose: ((instance: never) => void | Promise<void>) | undefined;
}

/**
 * Container de injeção de dependência.
 *
 * Substitui o `@Module` do NestJS mantendo o formato de declaração dos
 * `*.providers.ts` do FC3 — ver [ADR-0003](../../../../docs/adr/0003-di-manual-sem-nestjs.md).
 *
 * **Resolução é síncrona de propósito.** Fábricas assíncronas tornariam `get()`
 * viralmente `await` em todo lugar e criariam ordem de inicialização implícita.
 * O que precisa de I/O para nascer — a conexão do banco — é aberto por
 * `createContainer()` e registrado como valor pronto.
 */
export class Container {
  private readonly registrations = new Map<Token<unknown>, Registration>();
  private readonly instances = new Map<Token<unknown>, unknown>();
  /** Ordem de criação: o descarte acontece na ordem inversa. */
  private readonly created: Token<unknown>[] = [];
  private readonly resolving: Token<unknown>[] = [];
  private disposed = false;

  register(...providers: readonly AnyProvider[]): this {
    for (const provider of providers) {
      this.registrations.set(provider.provide, {
        provider,
        dispose: provider.dispose,
      });
    }
    return this;
  }

  has<T>(token: Token<T>): boolean {
    return this.registrations.has(token as Token<unknown>);
  }

  get<T>(token: Token<T>): T {
    if (this.disposed) {
      throw new ContainerError(`Container already disposed, cannot resolve ${token.description}`);
    }

    const key = token as Token<unknown>;
    const registration = this.registrations.get(key);

    if (!registration) {
      throw new ContainerError(
        `No provider registered for ${token.description}. ` +
          `Registered: ${this.registeredNames()}.`,
      );
    }

    if (this.instances.has(key)) {
      return this.instances.get(key) as T;
    }

    this.assertNoCycle(token);
    this.resolving.push(key);

    try {
      const instance = this.instantiate(registration.provider) as T;

      if ((registration.provider.scope ?? 'singleton') === 'singleton') {
        this.instances.set(key, instance);
        this.created.push(key);
      }

      return instance;
    } finally {
      this.resolving.pop();
    }
  }

  /**
   * Resolve tudo que está registrado.
   *
   * Chamado no boot: um token faltando ou um ciclo aparecem na inicialização,
   * e não na primeira vez que aquele caminho é exercitado.
   */
  validate(): void {
    for (const token of this.registrations.keys()) {
      this.get(token);
    }
  }

  async dispose(): Promise<void> {
    if (this.disposed) return;
    this.disposed = true;

    for (const token of [...this.created].reverse()) {
      const registration = this.registrations.get(token);
      const instance = this.instances.get(token);
      if (registration?.dispose && instance !== undefined) {
        await registration.dispose(instance as never);
      }
    }

    this.instances.clear();
    this.created.length = 0;
  }

  private instantiate(provider: AnyProvider): unknown {
    if (isValueProvider(provider)) {
      return provider.useValue;
    }

    if (isExistingProvider(provider)) {
      return this.get(provider.useExisting);
    }

    if (isFactoryProvider(provider)) {
      return provider.useFactory(...this.resolveDependencies(provider.inject));
    }

    if (isClassProvider(provider)) {
      return new provider.useClass(...this.resolveDependencies(provider.inject));
    }

    throw new ContainerError(
      `Invalid provider for ${(provider as AnyProvider).provide.description}`,
    );
  }

  private resolveDependencies(inject: readonly Token<unknown>[]): never[] {
    return inject.map((dependency) => this.get(dependency)) as never[];
  }

  private assertNoCycle<T>(token: Token<T>): void {
    const index = this.resolving.indexOf(token as Token<unknown>);
    if (index === -1) return;

    const path = [...this.resolving.slice(index), token]
      .map((entry) => entry.description)
      .join(' → ');

    throw new ContainerError(`Dependency cycle detected: ${path}`);
  }

  private registeredNames(): string {
    return [...this.registrations.keys()].map((entry) => entry.description).join(', ');
  }
}
