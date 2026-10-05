import { describe, expect, test } from 'vitest';

import { AggregateRoot } from './aggregate-root';
import type { IDomainEvent } from './events/domain-event.interface';
import { Uuid } from './value-objects/uuid.vo';

class StubEvent implements IDomainEvent {
  /* Literal: o bundler renomeia classe. Ver `domain-event.interface.ts`. */
  readonly event_name = 'StubEvent';
  occurred_on: Date;
  event_version = 1;

  constructor(
    public aggregate_id: Uuid,
    public name: string,
  ) {
    this.occurred_on = new Date();
  }
}

class StubAggregateRoot extends AggregateRoot {
  aggregate_id: Uuid;
  name: string;
  field1 = '';

  constructor(name: string, id: Uuid) {
    super();
    this.aggregate_id = id;
    this.name = name;
    this.registerHandler(StubEvent.name, (event) =>
      this.onStubEvent(event as StubEvent),
    );
  }

  get entity_id(): Uuid {
    return this.aggregate_id;
  }

  operation(): void {
    this.name = this.name.toUpperCase();
    this.applyEvent(new StubEvent(this.aggregate_id, this.name));
  }

  onStubEvent(event: StubEvent): void {
    this.field1 = event.name;
  }

  toJSON(): unknown {
    return {
      aggregate_id: this.aggregate_id,
      name: this.name,
      field1: this.field1,
    };
  }
}

describe('AggregateRoot', () => {
  test('o handler local reage ao próprio evento', () => {
    const aggregate = new StubAggregateRoot('test name', new Uuid());

    aggregate.operation();

    expect(aggregate.field1).toBe('TEST NAME');
  });

  test('eventos não despachados ficam pendentes até serem marcados', () => {
    const aggregate = new StubAggregateRoot('test name', new Uuid());
    aggregate.operation();

    expect(aggregate.getUncommittedEvents()).toHaveLength(1);

    const [event] = aggregate.getUncommittedEvents();
    aggregate.markEventAsDispatched(event!);

    expect(aggregate.getUncommittedEvents()).toHaveLength(0);
    expect(aggregate.events.size).toBe(1);
  });

  test('clearEvents limpa pendentes e despachados', () => {
    const aggregate = new StubAggregateRoot('test name', new Uuid());
    aggregate.operation();

    aggregate.clearEvents();

    expect(aggregate.events.size).toBe(0);
    expect(aggregate.dispatchedEvents.size).toBe(0);
  });
});
