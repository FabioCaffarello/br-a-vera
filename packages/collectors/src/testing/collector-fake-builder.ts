import { z } from 'zod';

import { defineCollector, type CollectorDefinition, type CollectorId } from '../collector';
import type { AuthRequirement, SiteId } from '../sites';

/**
 * Coletor válido para teste, no padrão `<Entity>FakeBuilder` do FC3.
 *
 * O padrão importa mais aqui do que em um agregado: um coletor tem doze campos,
 * e uma suíte que os repete inteiros a cada caso esconde qual deles o teste
 * está de fato exercitando. Com o builder, o `with*` que aparece **é** o
 * assunto do teste.
 */
export class CollectorFakeBuilder {
  private id: CollectorId = 'teste.fonte-chave.registros';
  private site: SiteId = 'fonte-chave';
  private auth: AuthRequirement = 'API_KEY';
  private version = 1;
  private ttlMs = 3_600_000;
  private produces: readonly string[] | 'QUALITATIVE' = ['registro.total'];

  static aCollector(): CollectorFakeBuilder {
    return new CollectorFakeBuilder();
  }

  withId(id: string): this {
    this.id = id as CollectorId;
    return this;
  }

  withSite(site: SiteId): this {
    this.site = site;
    return this;
  }

  withAuth(auth: AuthRequirement): this {
    this.auth = auth;
    return this;
  }

  withVersion(version: number): this {
    this.version = version;
    return this;
  }

  withTtlMs(ttlMs: number): this {
    this.ttlMs = ttlMs;
    return this;
  }

  withProduces(produces: readonly string[] | 'QUALITATIVE'): this {
    this.produces = produces;
    return this;
  }

  build(): CollectorDefinition<{ subject: string }, { total: number }> {
    return defineCollector({
      id: this.id,
      version: this.version,
      title: 'Coletor de teste',
      site: this.site,
      auth: this.auth,
      scope: 'SUBJECT',
      input: z.object({ subject: z.string().min(1) }),
      request: (input) => ({
        method: 'GET',
        path: '/api/registros',
        query: { subject: input.subject },
      }),
      payload: z.object({ total: z.number() }).strict(),
      ttlMs: this.ttlMs,
      cost: 'LOW',
      produces: this.produces,
    });
  }
}
