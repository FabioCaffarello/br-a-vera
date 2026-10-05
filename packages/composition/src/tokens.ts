import type { HttpClient } from '@br-a-vera/collectors/http/client';
import type { CredentialStore } from '@br-a-vera/collectors/http/credentials';
import type { CollectorRegistry } from '@br-a-vera/collectors/registry';
import type { SiteProfiles } from '@br-a-vera/collectors/sites';
import type { ApplicationService } from '@br-a-vera/core/shared/application/application.service';
import type { DomainEventMediator } from '@br-a-vera/core/shared/domain/events/domain-event-mediator';
import type { IUnitOfWork } from '@br-a-vera/core/shared/domain/repository/unit-of-work.interface';
import type { Database, Db } from '@br-a-vera/core/shared/infra/db/drizzle/client';
import type EventEmitter2 from 'eventemitter2';

import { token } from './container/token';

/**
 * Relógio injetável.
 *
 * Existe como dependência de primeira classe porque nada no sistema pode
 * decidir sozinho que horas são: `Provenance` exige `asOf`, os motores são
 * puros e as migrations recebem `now` por parâmetro. Um `new Date()` escondido
 * é o suficiente para tornar uma análise irreprodutível.
 */
export interface Clock {
  now(): Date;
}

export const systemClock: Clock = { now: () => new Date() };

export function fixedClock(instant: Date): Clock {
  return { now: () => new Date(instant.getTime()) };
}

/**
 * Tokens da aplicação.
 *
 * Um contexto novo acrescenta os seus aqui, agrupados sob um comentário com o
 * nome do contexto, e registra os providers em `modules/<ctx>.providers.ts`.
 */
export const TOKENS = {
  /* O kernel. */
  clock: token<Clock>('Clock'),
  database: token<Database>('Database'),
  db: token<Db>('Db'),
  eventEmitter: token<EventEmitter2>('EventEmitter2'),
  domainEventMediator: token<DomainEventMediator>('DomainEventMediator'),
  unitOfWork: token<IUnitOfWork>('UnitOfWork'),
  applicationService: token<ApplicationService>('ApplicationService'),

  /* A coleta. */
  siteProfiles: token<SiteProfiles>('SiteProfiles'),
  credentialStore: token<CredentialStore>('CredentialStore'),
  httpClient: token<HttpClient>('HttpClient'),
  collectorRegistry: token<CollectorRegistry>('CollectorRegistry'),
} as const;
