import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { HttpClient } from '@br-a-vera/collectors/http/client';
import { ApplicationService } from '@br-a-vera/core/shared/application/application.service';
import { DomainEventMediator } from '@br-a-vera/core/shared/domain/events/domain-event-mediator';
import { UnitOfWorkLibsql } from '@br-a-vera/core/shared/infra/db/drizzle/unit-of-work-libsql';
import { createTestDatabase } from '@br-a-vera/core/shared/infra/testing/database';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { createContainer, disposeContainer, getContainer } from './create-container';
import { fixedClock, TOKENS } from './tokens';

const NOW = new Date('2026-09-02T12:00:00.000Z');

let dir: string;

beforeEach(async () => {
  dir = await mkdtemp(join(tmpdir(), 'bravera-container-'));
});

afterEach(async () => {
  await disposeContainer();
  await rm(dir, { recursive: true, force: true });
});

async function containerWithTempDb() {
  const database = await createTestDatabase();
  const container = await createContainer({ database, clock: fixedClock(NOW) });
  return { container, database };
}

describe('createContainer', () => {
  it('resolve o grafo inteiro sem token faltando nem ciclo', async () => {
    const { container } = await containerWithTempDb();

    // `validate()` é o que o boot chama: problema de fiação aparece na
    // inicialização, e não na primeira vez que o caminho é exercitado.
    expect(() => container.validate()).not.toThrow();
    await container.dispose();
  });

  it('monta as peças do kernel com os tipos certos', async () => {
    const { container } = await containerWithTempDb();

    expect(container.get(TOKENS.unitOfWork)).toBeInstanceOf(UnitOfWorkLibsql);
    expect(container.get(TOKENS.applicationService)).toBeInstanceOf(ApplicationService);
    expect(container.get(TOKENS.domainEventMediator)).toBeInstanceOf(DomainEventMediator);
    expect(container.get(TOKENS.clock).now()).toStrictEqual(NOW);

    await container.dispose();
  });

  it('a coleta sai do container, e o cliente HTTP usa os perfis e as credenciais dele', async () => {
    /*
     * O que CLI e web precisam responder igual mora aqui: se cada borda montasse
     * o próprio cliente, a credencial carregada por uma não existiria para a
     * outra.
     */
    const { container } = await containerWithTempDb();
    const client = container.get(TOKENS.httpClient);

    expect(client).toBeInstanceOf(HttpClient);
    expect(container.get(TOKENS.httpClient)).toBe(client);
    expect(client.credentials).toBe(container.get(TOKENS.credentialStore));
    expect(client.profiles()).toBe(container.get(TOKENS.siteProfiles));
    expect(container.get(TOKENS.collectorRegistry).size).toBe(0);

    await container.dispose();
  });

  it('a conexão do drizzle vem do mesmo Database', async () => {
    const { container, database } = await containerWithTempDb();

    expect(container.get(TOKENS.db)).toBe(database.db);
    await container.dispose();
  });

  it('o ApplicationService recebe a mesma unidade de trabalho do container', async () => {
    const { container } = await containerWithTempDb();
    const uow = container.get(TOKENS.unitOfWork);

    // Se fossem instâncias diferentes, o use case escreveria numa transação e
    // o serviço commitaria outra.
    await container.get(TOKENS.applicationService).run(async () => {
      expect((uow as UnitOfWorkLibsql).hasOpenTransaction()).toBe(true);
    });

    await container.dispose();
  });

  it('dispose fecha a conexão do banco', async () => {
    const { container, database } = await containerWithTempDb();
    container.get(TOKENS.database);

    await container.dispose();

    await expect(database.client.execute('SELECT 1')).rejects.toThrow();
  });

  it('cria o diretório do arquivo de banco quando ele não existe', async () => {
    const container = await createContainer({
      env: { BRAVERA_DB_URL: `file:${join(dir, 'fundo', 'db.sqlite')}` },
    });

    expect(container.get(TOKENS.database).url).toContain('fundo');
    await container.dispose();
  });
});

describe('getContainer', () => {
  it('devolve o mesmo container em chamadas repetidas', async () => {
    const options = { env: { BRAVERA_DB_URL: `file:${join(dir, 'a.db')}` } };

    const [first, second] = await Promise.all([
      getContainer(options),
      getContainer(options),
    ]);

    // A promessa é guardada, não o container: duas chamadas concorrentes
    // durante o boot compartilham a mesma inicialização.
    expect(first).toBe(second);
  });

  it('disposeContainer libera o singleton, e o próximo é novo', async () => {
    const options = { env: { BRAVERA_DB_URL: `file:${join(dir, 'b.db')}` } };
    const first = await getContainer(options);

    await disposeContainer();
    const second = await getContainer(options);

    expect(second).not.toBe(first);
    await disposeContainer();
  });

  it('disposeContainer sem container é inofensivo', async () => {
    await expect(disposeContainer()).resolves.toBeUndefined();
  });
});
