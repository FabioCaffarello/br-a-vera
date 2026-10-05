import { describe, expect, it, vi } from 'vitest';
import { z } from 'zod';

import { defineCollector, type CollectorDefinition } from '../collector';
import {
  CollectorInputError,
  PayloadContractError,
  SessionExpiredError,
  WriteMethodBlockedError,
} from '../errors';
import { SAFE_POST_COLLECTORS } from '../registry';
import { HttpClient, type FetchLike } from '../http/client';
import type { SiteProfiles } from '../sites';
import { InMemorySnapshotSink } from '../testing/in-memory-snapshot-sink';
import { FAKE_SITE_PROFILES } from '../testing/site-profiles-fake';

import { SiteRateLimiter } from './rate-limiter';
import { CollectorRunner } from './runner';

/**
 * O runner ponta a ponta, com `fetch`, relógio e `sleep` injetados. Nenhum caso
 * toca a rede nem espera de verdade.
 */

const NOW = new Date('2026-09-03T12:00:00.000Z');

const REGISTROS = defineCollector({
  id: 'teste.fonte-chave.registros',
  version: 1,
  title: 'Registros',
  site: 'fonte-chave',
  auth: 'API_KEY',
  scope: 'SUBJECT',
  input: z.object({ subject: z.string().min(1) }),
  request: (input) => ({
    method: 'GET' as const,
    path: '/api/registros',
    query: { subject: input.subject },
  }),
  payload: z.object({ total: z.number() }).strict(),
  ttlMs: 3_600_000,
  cost: 'LOW',
  produces: ['registro.total'],
});

interface Harness {
  readonly runner: CollectorRunner;
  readonly sink: InMemorySnapshotSink;
  readonly fetchImpl: ReturnType<typeof vi.fn<FetchLike>>;
  readonly slept: number[];
  advance(ms: number): void;
}

/**
 * Perfis com intervalo zero.
 *
 * O rate limiter e o backoff dormem no mesmo relógio; sem zerar o intervalo, os
 * dois se misturariam no array `slept` e o teste de backoff mediria as duas
 * coisas. Há um caso próprio, mais abaixo, para a interação entre eles.
 */
const NO_INTERVAL: SiteProfiles = Object.fromEntries(
  Object.values(FAKE_SITE_PROFILES).map((profile) => [profile.id, { ...profile, minIntervalMs: 0 }]),
);

function harness(responses: (() => Response)[] | FetchLike): Harness {
  const fetchImpl = vi.fn<FetchLike>(
    typeof responses === 'function'
      ? responses
      : (() => {
          let call = 0;
          return () => {
            const make = responses[Math.min(call, responses.length - 1)];
            call += 1;
            return Promise.resolve(make!());
          };
        })(),
  );

  const sink = new InMemorySnapshotSink();
  const slept: number[] = [];
  let current = NOW.getTime();

  const now = () => new Date(current);
  const sleep = async (ms: number) => {
    slept.push(ms);
    current += ms;
  };

  const runner = new CollectorRunner({
    client: new HttpClient({ profiles: FAKE_SITE_PROFILES, fetchImpl }),
    sink,
    now,
    sleep,
    limiter: new SiteRateLimiter(NO_INTERVAL, { now, sleep }),
    retry: { attempts: 3, baseDelayMs: 100, maxDelayMs: 1_000 },
  });

  return { runner, sink, fetchImpl, slept, advance: (ms) => (current += ms) };
}

const ok = () => new Response(JSON.stringify({ total: 10 }));

/** Captura o erro tipado: `rejects.toThrow` não dá acesso aos campos. */
async function contractErrorFrom(promise: Promise<unknown>): Promise<PayloadContractError> {
  try {
    await promise;
  } catch (error) {
    return error as PayloadContractError;
  }

  throw new Error('esperava PayloadContractError, mas a chamada resolveu.');
}

describe('CollectorRunner — caminho feliz', () => {
  it('coleta, valida e persiste o snapshot', async () => {
    const { runner, sink, fetchImpl } = harness([ok]);

    const result = await runner.run(REGISTROS, { subject: '204554' });

    expect(result.outcome).toBe('OK');
    expect(result.snapshot?.status).toBe('OK');
    expect(sink.snapshots).toHaveLength(1);
    expect(sink.snapshots[0]).toMatchObject({
      collectorId: 'teste.fonte-chave.registros',
      collectorVersion: 1,
      site: 'fonte-chave',
      status: 'OK',
      payload: { total: 10 },
    });
    expect(fetchImpl).toHaveBeenCalledOnce();
  });

  it('registra a execução, com hash, bytes e tentativas', async () => {
    // Observabilidade da coleta é dado, não log: é assim que o
    // `collect status` responde o que rodou.
    const { runner, sink } = harness([ok]);

    await runner.run(REGISTROS, { subject: '204554' });

    expect(sink.lastRun).toMatchObject({
      collectorId: 'teste.fonte-chave.registros',
      outcome: 'OK',
      attempts: 1,
      error: undefined,
    });
    expect(sink.lastRun?.bytes).toBeGreaterThan(0);
    expect(sink.lastRun?.requestHash).toMatch(/^[0-9a-f]{64}$/);
  });
});

describe('CollectorRunner — cache', () => {
  it('a segunda coleta idêntica não chama a rede', async () => {
    const { runner, sink, fetchImpl } = harness([ok]);

    await runner.run(REGISTROS, { subject: '204554' });
    const second = await runner.run(REGISTROS, { subject: '204554' });

    expect(second.outcome).toBe('CACHE_HIT');
    expect(fetchImpl).toHaveBeenCalledOnce();
    expect(sink.snapshots).toHaveLength(1);
  });

  it('entrada diferente não usa o cache da outra', async () => {
    const { runner, fetchImpl } = harness([ok]);

    await runner.run(REGISTROS, { subject: '204554' });
    await runner.run(REGISTROS, { subject: '160976' });

    expect(fetchImpl).toHaveBeenCalledTimes(2);
  });

  it('snapshot vencido é buscado de novo', async () => {
    const { runner, fetchImpl, advance } = harness([ok]);

    await runner.run(REGISTROS, { subject: '204554' });
    advance(REGISTROS.ttlMs + 1);
    await runner.run(REGISTROS, { subject: '204554' });

    expect(fetchImpl).toHaveBeenCalledTimes(2);
  });

  it('--force ignora o cache', async () => {
    const { runner, fetchImpl } = harness([ok]);

    await runner.run(REGISTROS, { subject: '204554' });
    const forced = await runner.run(REGISTROS, { subject: '204554' }, { force: true });

    expect(forced.outcome).toBe('OK');
    expect(fetchImpl).toHaveBeenCalledTimes(2);
  });

  it('ttl zero significa sempre buscar', async () => {
    const { runner, fetchImpl } = harness([ok]);
    const semCache: CollectorDefinition<{ subject: string }, { total: number }> = {
      ...REGISTROS,
      ttlMs: 0,
    };

    await runner.run(semCache, { subject: '204554' });
    await runner.run(semCache, { subject: '204554' });

    expect(fetchImpl).toHaveBeenCalledTimes(2);
  });

  it('cache hit também vira run registrado', async () => {
    const { runner, sink } = harness([ok]);

    await runner.run(REGISTROS, { subject: '204554' });
    await runner.run(REGISTROS, { subject: '204554' });

    expect(sink.runs.map((run) => run.outcome)).toEqual(['OK', 'CACHE_HIT']);
  });
});

describe('CollectorRunner — contrato de payload', () => {
  it('campo a mais quebra o contrato e vira snapshot CONTRACT_ERROR', async () => {
    // O corpo cru é a prova do que a fonte mudou. Descartá-lo deixaria o
    // sistema sabendo que quebrou sem o material para descobrir o quê.
    const { runner, sink } = harness([() => new Response(JSON.stringify({ total: 10, novo: 1 }))]);

    await expect(runner.run(REGISTROS, { subject: '204554' })).rejects.toThrow(PayloadContractError);

    expect(sink.snapshots).toHaveLength(1);
    expect(sink.snapshots[0]).toMatchObject({
      status: 'CONTRACT_ERROR',
      payload: { total: 10, novo: 1 },
    });
    expect(sink.snapshots[0]?.contractError).toContain('novo');
  });

  it('o erro aponta o snapshot gravado', async () => {
    const { runner } = harness([() => new Response(JSON.stringify({ total: 'texto' }))]);

    const error = await contractErrorFrom(runner.run(REGISTROS, { subject: '204554' }));

    expect(error.snapshotId).toBe('snap-1');
    expect(error.collectorId).toBe('teste.fonte-chave.registros');
  });

  it('snapshot quebrado não vira cache', async () => {
    // Servi-lo do cache esconderia a quebra até o TTL vencer.
    const { runner, fetchImpl } = harness([() => new Response(JSON.stringify({ total: 'texto' }))]);

    await expect(runner.run(REGISTROS, { subject: '204554' })).rejects.toThrow(PayloadContractError);
    await expect(runner.run(REGISTROS, { subject: '204554' })).rejects.toThrow(PayloadContractError);

    expect(fetchImpl).toHaveBeenCalledTimes(2);
  });

  it('não repete: payload fora do contrato não melhora com retry', async () => {
    const { runner, fetchImpl } = harness([() => new Response(JSON.stringify({ total: 'texto' }))]);

    await expect(runner.run(REGISTROS, { subject: '204554' })).rejects.toThrow(PayloadContractError);

    expect(fetchImpl).toHaveBeenCalledOnce();
  });
});

describe('CollectorRunner — entrada', () => {
  it('entrada inválida falha antes de qualquer rede', async () => {
    const { runner, fetchImpl, sink } = harness([ok]);

    await expect(runner.run(REGISTROS, { subject: '' })).rejects.toThrow(CollectorInputError);

    expect(fetchImpl).not.toHaveBeenCalled();
    expect(sink.runs).toHaveLength(0);
  });
});

describe('CollectorRunner — retry e backoff', () => {
  it('429 é repetido com espera exponencial', async () => {
    let call = 0;
    const { runner, slept, fetchImpl } = harness(() => {
      call += 1;
      return Promise.resolve(
        call < 3 ? new Response('slow down', { status: 429 }) : new Response(JSON.stringify({ total: 10 })),
      );
    });

    const result = await runner.run(REGISTROS, { subject: '204554' });

    expect(result.outcome).toBe('OK');
    expect(result.attempts).toBe(3);
    expect(fetchImpl).toHaveBeenCalledTimes(3);
    expect(slept).toEqual([100, 200]);
  });

  it('5xx é repetido', async () => {
    let call = 0;
    const { runner, fetchImpl } = harness(() => {
      call += 1;
      return Promise.resolve(
        call < 2 ? new Response('boom', { status: 503 }) : new Response(JSON.stringify({ total: 10 })),
      );
    });

    await expect(runner.run(REGISTROS, { subject: '204554' })).resolves.toMatchObject({ outcome: 'OK' });
    expect(fetchImpl).toHaveBeenCalledTimes(2);
  });

  it('falha de rede é repetida', async () => {
    let call = 0;
    const { runner, fetchImpl } = harness(() => {
      call += 1;
      if (call < 2) return Promise.reject(new Error('ECONNREFUSED'));
      return Promise.resolve(new Response(JSON.stringify({ total: 10 })));
    });

    await expect(runner.run(REGISTROS, { subject: '204554' })).resolves.toMatchObject({ outcome: 'OK' });
    expect(fetchImpl).toHaveBeenCalledTimes(2);
  });

  it('404 não é repetido: não melhora tentando de novo', async () => {
    const { runner, fetchImpl, sink } = harness([() => new Response('nope', { status: 404 })]);

    await expect(runner.run(REGISTROS, { subject: '204554' })).rejects.toThrow(/HTTP 404/);

    expect(fetchImpl).toHaveBeenCalledOnce();
    expect(sink.lastRun).toMatchObject({ outcome: 'FAILED', attempts: 1 });
  });

  it('desiste depois do limite e registra a falha', async () => {
    const { runner, fetchImpl, sink } = harness([() => new Response('slow', { status: 429 })]);

    await expect(runner.run(REGISTROS, { subject: '204554' })).rejects.toThrow(/rate limit/);

    expect(fetchImpl).toHaveBeenCalledTimes(3);
    expect(sink.lastRun).toMatchObject({ outcome: 'FAILED', attempts: 3 });
    expect(sink.snapshots).toHaveLength(0);
  });

  it.each([401, 403])('%s vira SessionExpiredError e não é repetido', async (status) => {
    // É a tradução que faz o resto do sistema funcionar: sem ela, sessão
    // vencida chega às bordas como erro genérico, e o código de saída 2 e o
    // aviso de credencial nunca disparam.
    const { runner, fetchImpl, sink } = harness([() => new Response('nope', { status })]);

    const error = await runner.run(REGISTROS, { subject: '204554' }).catch((caught: unknown) => caught);

    expect(error).toBeInstanceOf(SessionExpiredError);
    expect((error as SessionExpiredError).sites).toEqual(['fonte-chave']);
    expect(fetchImpl).toHaveBeenCalledOnce();
    expect(sink.lastRun).toMatchObject({ outcome: 'FAILED' });
  });

  it('o retry respeita o intervalo do site, não só o backoff', async () => {
    // Com o intervalo do perfil (1s), a segunda tentativa espera o intervalo
    // mesmo com backoff menor — repetir depressa é o que gera 429.
    const fetchImpl = vi.fn<FetchLike>(() =>
      Promise.resolve(new Response('slow', { status: 429 })),
    );
    const slept: number[] = [];
    let current = NOW.getTime();
    const now = () => new Date(current);
    const sleep = async (ms: number) => {
      slept.push(ms);
      current += ms;
    };

    const runner = new CollectorRunner({
      client: new HttpClient({ profiles: FAKE_SITE_PROFILES, fetchImpl }),
      sink: new InMemorySnapshotSink(),
      now,
      sleep,
      limiter: new SiteRateLimiter(FAKE_SITE_PROFILES, { now, sleep }),
      retry: { attempts: 2, baseDelayMs: 100, maxDelayMs: 1_000 },
    });

    await expect(runner.run(REGISTROS, { subject: '204554' })).rejects.toThrow();

    // 100ms de backoff + 900ms para completar o intervalo de 1s do site.
    expect(slept).toEqual([100, 900]);
  });

  it('o backoff respeita o teto', async () => {
    const { runner, slept } = harness([() => new Response('slow', { status: 429 })]);

    await expect(runner.run(REGISTROS, { subject: '204554' })).rejects.toThrow();

    expect(Math.max(...slept)).toBeLessThanOrEqual(1_000);
  });
});

describe('CollectorRunner — a trava de somente-leitura', () => {
  it('recusa POST de coletor fora de SAFE_POST_COLLECTORS, antes de tocar a rede', async () => {
    // É a ADR-0007 em runtime. Não é defesa contra ataque: é defesa contra
    // distração — o dia em que alguém copiar um coletor e trocar o método sem
    // pensar no que isso significa para o sistema de outra pessoa.
    const ESCRITA = defineCollector({
      id: 'teste.fonte-token.manifestacao',
      version: 1,
      title: 'Registro de manifestação',
      site: 'fonte-token',
      auth: 'BEARER',
      scope: 'GLOBAL',
      input: z.object({ value: z.number() }),
      request: (input) => ({ method: 'POST', path: '/manifestacoes', body: input }),
      payload: z.unknown(),
      ttlMs: 0,
      cost: 'LOW',
      produces: 'QUALITATIVE',
    });

    const { runner, fetchImpl } = harness(() => {
      throw new Error('a rede não pode ser tocada por um coletor de escrita');
    });

    await expect(runner.run(ESCRITA, { value: 1000 })).rejects.toThrow(WriteMethodBlockedError);

    // O ponto não é só o erro: a requisição não chega a existir.
    expect(fetchImpl).not.toHaveBeenCalled();
  });

  it('a lista de POST autorizados está vazia', () => {
    // Vazia por decisão, não por esquecimento: ver o comentário em
    // SAFE_POST_COLLECTORS.
    expect(SAFE_POST_COLLECTORS).toEqual([]);
  });
});

describe('CollectorRunner — redação', () => {
  it('corpo em texto é redigido antes de persistir', async () => {
    // HTML e CSV podem carregar e-mail e token no corpo. O snapshot é para
    // sempre.
    // Declarado inteiro, e não espalhando `REGISTROS`: mudar o `payload` de um
    // coletor por spread mantém a assinatura de `redact` do payload antigo,
    // que passou a ser tipada em função dele.
    const TEXTO = defineCollector({
      id: 'teste.fonte-cookie.pagina',
      version: 1,
      title: 'Página em HTML',
      site: 'fonte-cookie',
      auth: 'COOKIE',
      scope: 'SUBJECT',
      input: z.object({ subject: z.string().min(1) }),
      request: () => ({ method: 'GET', path: '/t/1', responseType: 'text' }),
      payload: z.string(),
      ttlMs: 0,
      cost: 'LOW',
      produces: 'QUALITATIVE',
    });

    const { runner, sink } = harness([
      () => new Response('post de fulano@example.com com Bearer abc.def'),
    ]);

    await runner.run(TEXTO, { subject: 'x' });

    expect(sink.snapshots[0]?.payload).toBe('post de [EMAIL_REDACTED] com Bearer [REDACTED]');
  });
});
