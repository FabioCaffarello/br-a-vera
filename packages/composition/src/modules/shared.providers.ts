import { ApplicationService } from '@br-a-vera/core/shared/application/application.service';
import { DomainEventMediator } from '@br-a-vera/core/shared/domain/events/domain-event-mediator';
import type { Database } from '@br-a-vera/core/shared/infra/db/drizzle/client';
import { UnitOfWorkLibsql } from '@br-a-vera/core/shared/infra/db/drizzle/unit-of-work-libsql';
import EventEmitter2 from 'eventemitter2';

import type { AnyProvider } from '../container/provider';
import { provideFactory, provideValue } from '../container/provider';
import { type Clock, TOKENS } from '../tokens';

/**
 * Providers do kernel.
 *
 * Mesmo formato dos `*.providers.ts` do FC3 — agrupados por natureza, com as
 * dependências declaradas explicitamente em `inject`.
 *
 * **Sobre a unidade de trabalho ser singleton.** É a mesma escolha do FC3, e
 * ela só é segura porque `UnitOfWorkLibsql` distingue aninhamento real de
 * concorrência (via `AsyncLocalStorage`): duas operações simultâneas não
 * entram na mesma transação em silêncio — a segunda falha alto.
 */
export function sharedProviders(input: {
  database: Database;
  clock: Clock;
}): readonly AnyProvider[] {
  const INFRA = [
    provideValue(TOKENS.clock, input.clock),
    provideValue(TOKENS.database, input.database, {
      dispose: (database) => database.close(),
    }),
    provideFactory(TOKENS.db, [TOKENS.database], (database) => database.db),
    provideValue(TOKENS.eventEmitter, new EventEmitter2()),
  ];

  const APPLICATION = [
    provideFactory(
      TOKENS.domainEventMediator,
      [TOKENS.eventEmitter],
      (eventEmitter) => new DomainEventMediator(eventEmitter),
    ),
    provideFactory(
      TOKENS.unitOfWork,
      [TOKENS.database],
      (database) => new UnitOfWorkLibsql(database),
      { dispose: (uow) => (uow as UnitOfWorkLibsql).dispose() },
    ),
    provideFactory(
      TOKENS.applicationService,
      [TOKENS.unitOfWork, TOKENS.domainEventMediator],
      (unitOfWork, mediator) => new ApplicationService(unitOfWork, mediator),
    ),
  ];

  return [...INFRA, ...APPLICATION];
}
