import EventEmitter2 from 'eventemitter2';
import { sql } from 'drizzle-orm';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { ApplicationService } from '../../../application/application.service';
import { AggregateRoot } from '../../../domain/aggregate-root';
import { DomainEventMediator } from '../../../domain/events/domain-event-mediator';
import { InvalidArgumentError } from '../../../domain/errors/invalid-argument.error';
import type { IDomainEvent } from '../../../domain/events/domain-event.interface';
import { Uuid } from '../../../domain/value-objects/uuid.vo';
import { createTestDatabase, type TestDatabase } from '../../testing/database';
import { APP_METADATA_KEYS, appMetadata } from './schema';
import { UnitOfWorkLibsql } from './unit-of-work-libsql';

let database: TestDatabase;
let uow: UnitOfWorkLibsql;

beforeEach(async () => {
  database = await createTestDatabase();
  uow = new UnitOfWorkLibsql(database);
});

afterEach(async () => {
  await uow.dispose();
  await database.dispose();
});

async function insert(key: string): Promise<void> {
  await uow
    .getTransaction()
    .insert(appMetadata)
    .values({ key, value: 'x', updatedAt: '2026-01-01T00:00:00.000Z' });
}

async function countKeys(): Promise<number> {
  const row = await database.db.get<{ total: number }>(
    sql`SELECT count(*) AS total FROM app_metadata WHERE key NOT LIKE 'schema_%'`,
  );
  return Number(row?.total ?? 0);
}

describe('UnitOfWorkLibsql', () => {
  describe('commit e rollback', () => {
    it('persiste o que foi escrito dentro da transação', async () => {
      await uow.start();
      await insert('committed');
      await uow.commit();

      expect(await countKeys()).toBe(1);
    });

    it('descarta tudo no rollback', async () => {
      await uow.start();
      await insert('rolled-back');
      await uow.rollback();

      expect(await countKeys()).toBe(0);
    });

    it('escrita fora da transação vai direto ao banco', async () => {
      await insert('sem-transacao');

      expect(await countKeys()).toBe(1);
      expect(uow.hasOpenTransaction()).toBe(false);
    });

    it('recusa iniciar duas vezes', async () => {
      await uow.start();

      await expect(uow.start()).rejects.toThrow(/already started/);
      await uow.rollback();
    });

    it('recusa commit sem transação', async () => {
      await expect(uow.commit()).rejects.toThrow(InvalidArgumentError);
    });

    it('rollback sem transação é inofensivo', async () => {
      // `ApplicationService.fail()` pode ser chamado depois de um commit que já
      // fechou a transação; abortar aqui esconderia o erro original.
      await expect(uow.rollback()).resolves.toBeUndefined();
    });
  });

  describe('do()', () => {
    it('commita quando o trabalho termina', async () => {
      await uow.do(async () => insert('ok'));

      expect(await countKeys()).toBe(1);
      expect(uow.hasOpenTransaction()).toBe(false);
    });

    it('faz rollback e repropaga quando o trabalho lança', async () => {
      await expect(
        uow.do(async () => {
          await insert('vai-sumir');
          throw new Error('falhou no meio');
        }),
      ).rejects.toThrow('falhou no meio');

      expect(await countKeys()).toBe(0);
      expect(uow.hasOpenTransaction()).toBe(false);
    });

    it('trabalho aninhado reusa a transação de fora', async () => {
      await uow.do(async (outer) => {
        await insert('externo');
        await outer.do(async () => insert('interno'));
        // O aninhado não commitou por conta própria.
        expect(uow.hasOpenTransaction()).toBe(true);
      });

      expect(await countKeys()).toBe(2);
    });

    it('falha no aninhado descarta o trabalho externo também', async () => {
      await expect(
        uow.do(async (outer) => {
          await insert('externo');
          await outer.do(async () => {
            await insert('interno');
            throw new Error('falha no aninhado');
          });
        }),
      ).rejects.toThrow('falha no aninhado');

      expect(await countKeys()).toBe(0);
    });

    it('devolve o resultado do trabalho', async () => {
      expect(await uow.do(async () => 'resultado')).toBe('resultado');
    });

    /**
     * A instância é singleton no container, e "existe transação aberta" é
     * ambíguo: pode ser trabalho aninhado — que deve reusar — ou outra operação
     * em paralelo — que não deve. O AsyncLocalStorage desfaz a ambiguidade.
     */
    it('operação concorrente falha alto em vez de entrar na transação alheia', async () => {
      let liberar!: () => void;
      const pausa = new Promise<void>((resolve) => {
        liberar = resolve;
      });

      const primeira = uow.do(async () => {
        await insert('primeira');
        await pausa;
      });

      // Fora do contexto assíncrono da primeira: não é aninhamento.
      const segunda = uow.do(async () => insert('segunda'));

      await expect(segunda).rejects.toThrow(/already started/);
      liberar();
      await primeira;

      expect(await countKeys()).toBe(1);
    });
  });

  describe('agregados registrados', () => {
    class StubAggregate extends AggregateRoot {
      readonly id = new Uuid();
      get entity_id(): Uuid {
        return this.id;
      }
      toJSON(): unknown {
        return {};
      }
    }

    it('acumula e limpa ao encerrar a transação', async () => {
      const aggregate = new StubAggregate();

      await uow.do(async (inner) => {
        inner.addAggregateRoot(aggregate);
        expect(inner.getAggregateRoots()).toHaveLength(1);
      });

      expect(uow.getAggregateRoots()).toHaveLength(0);
    });
  });

  describe('integração com o ApplicationService', () => {
    class Registered implements IDomainEvent {
  /* Literal: o bundler renomeia classe. Ver `domain-event.interface.ts`. */
  readonly event_name = 'Registered';
      readonly aggregate_id = new Uuid();
      readonly occurred_on = new Date('2026-01-01T00:00:00.000Z');
      readonly event_version = 1;
    }

    class StubAggregate extends AggregateRoot {
      readonly id = new Uuid();
      get entity_id(): Uuid {
        return this.id;
      }
      register(): void {
        this.applyEvent(new Registered());
      }
      toJSON(): unknown {
        return {};
      }
    }

    /**
     * O `ApplicationService` foi portado do FC3 sem alteração de semântica.
     * Este teste confirma que ele funciona sobre a transação real: eventos de
     * domínio publicados antes do commit, integração depois.
     */
    it('run() commita e publica eventos na ordem', async () => {
      const mediator = new DomainEventMediator(new EventEmitter2());
      const service = new ApplicationService(uow, mediator);
      const order: string[] = [];

      mediator.register(Registered.name, () => {
        order.push('domain-event');
      });

      await service.run(async () => {
        const aggregate = new StubAggregate();
        aggregate.register();
        uow.addAggregateRoot(aggregate);
        await insert('via-application-service');
        order.push('work');
      });

      expect(order).toStrictEqual(['work', 'domain-event']);
      expect(await countKeys()).toBe(1);
    });

    it('run() descarta a escrita quando o trabalho falha', async () => {
      const service = new ApplicationService(
        uow,
        new DomainEventMediator(new EventEmitter2()),
      );

      await expect(
        service.run(async () => {
          await insert('vai-sumir');
          throw new Error('regra de negócio violada');
        }),
      ).rejects.toThrow('regra de negócio violada');

      expect(await countKeys()).toBe(0);
    });
  });

  it('getTransaction devolve a conexão transacional dentro da transação', async () => {
    const outside = uow.getTransaction();

    await uow.do(async () => {
      expect(uow.getTransaction()).not.toBe(outside);
    });

    expect(uow.getTransaction()).toBe(outside);
  });

  it('dispose fecha transação esquecida em aberto', async () => {
    await uow.start();
    await insert('esquecido');

    await uow.dispose();

    expect(uow.hasOpenTransaction()).toBe(false);
    expect(await countKeys()).toBe(0);
  });

  it('o banco de teste já vem migrado', async () => {
    const row = await database.db.get<{ value: string }>(
      sql`SELECT value FROM app_metadata WHERE key = ${APP_METADATA_KEYS.SCHEMA_INITIALISED_BY}`,
    );

    expect(row?.value).toBe('test');
  });
});
