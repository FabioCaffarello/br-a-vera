import { randomUUID } from 'node:crypto';

import { ValueObject } from '../value-object';

/** Mesmo formato aceito pelo `validate` do pacote `uuid`, incluindo o nil UUID. */
const UUID_PATTERN =
  /^(?:[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}|00000000-0000-0000-0000-000000000000)$/i;

/**
 * Portado de FC3. Única mudança: `randomUUID` do Node e validação por regex no
 * lugar do pacote `uuid` — mesmo formato, uma dependência a menos.
 */
export class Uuid extends ValueObject {
  readonly id: string;

  constructor(id?: string) {
    super();
    this.id = id ?? randomUUID();
    this.validate();
  }

  private validate(): void {
    if (!UUID_PATTERN.test(this.id)) {
      throw new InvalidUuidError();
    }
  }

  override toString(): string {
    return this.id;
  }
}

export class InvalidUuidError extends Error {
  constructor(message?: string) {
    super(message ?? 'ID must be a valid UUID');
    this.name = 'InvalidUuidError';
  }
}
