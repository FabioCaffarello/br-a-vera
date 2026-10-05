import type { CollectorDefinition } from '../collector';
import {
  SourceHttpError,
  SessionExpiredError,
  CollectorInputError,
  PayloadContractError,
  WriteMethodBlockedError,
} from '../errors';
import type { HttpClient } from '../http/client';
import { redactSecrets } from '../redact';

import { SAFE_POST_COLLECTORS, type AnyCollector } from '../registry';

import { requestHash } from './request-hash';
import { realSleep, SiteRateLimiter, type Sleep } from './rate-limiter';
import type { CollectorRun, ISnapshotSink, RunOutcome, SnapshotRef } from './snapshot';

/**
 * Executa um coletor: cache, fila, retry, validação e persistência.
 *
 * O runner é o único lugar que sabe **como** coletar. Um `CollectorDefinition`
 * descreve *o que* buscar e o `HttpClient` sabe falar HTTP; nenhum dos dois
 * conhece TTL, rate limit ou snapshot. Cada passo existe por um motivo
 * específico, documentado abaixo.
 */

/** Status que valem outra tentativa: são transitórios por natureza. */
const RETRYABLE_STATUS = (status: number | undefined): boolean =>
  status === 429 || (status !== undefined && status >= 500 && status < 600);

/** A fonte recusou a credencial. Não é transitório: falta logar. */
const SESSION_STATUS = (status: number | undefined): boolean =>
  status === 401 || status === 403;

export interface CollectionResult {
  readonly collectorId: string;
  readonly outcome: RunOutcome;
  readonly snapshot: SnapshotRef | undefined;
  readonly durationMs: number;
  readonly attempts: number;
}

export interface RetryPolicy {
  /** Tentativas totais, incluindo a primeira. */
  readonly attempts: number;
  readonly baseDelayMs: number;
  readonly maxDelayMs: number;
}

export const DEFAULT_RETRY: RetryPolicy = {
  attempts: 3,
  baseDelayMs: 1_000,
  maxDelayMs: 30_000,
};

export interface CollectorRunnerDeps {
  readonly client: HttpClient;
  readonly sink: ISnapshotSink;
  /** Relógio injetado: TTL e duração precisam ser reprodutíveis em teste. */
  readonly now: () => Date;
  readonly sleep?: Sleep;
  readonly limiter?: SiteRateLimiter;
  readonly retry?: RetryPolicy;
  /** Identidade do snapshot. Injetável para o teste ser determinístico. */
  readonly newSnapshotId?: () => string;
}

export interface RunOptions {
  /** Ignora o cache e busca de novo. É o `--force` do CLI. */
  readonly force?: boolean;
}

export class CollectorRunner {
  private readonly sleep: Sleep;
  private readonly limiter: SiteRateLimiter;
  private readonly retry: RetryPolicy;

  constructor(private readonly deps: CollectorRunnerDeps) {
    this.sleep = deps.sleep ?? realSleep;
    this.retry = deps.retry ?? DEFAULT_RETRY;
    // Os perfis saem do cliente, já resolvidos com o ambiente: o intervalo
    // mínimo tem de ser o mesmo que o transporte usa.
    this.limiter =
      deps.limiter ??
      new SiteRateLimiter(deps.client.profiles(), { now: deps.now, sleep: this.sleep });
  }

  async run<Input, Payload>(
    collector: CollectorDefinition<Input, Payload>,
    rawInput: unknown,
    options: RunOptions = {},
  ): Promise<CollectionResult> {
    const startedAt = this.deps.now();

    // 1. Entrada validada **antes** de qualquer rede: parâmetro errado deve
    //    falhar aqui, e não virar uma chamada que volta 400 e queima intervalo.
    const parsed = collector.input.safeParse(rawInput);

    if (!parsed.success) {
      throw new CollectorInputError(collector.id, describeZodError(parsed.error));
    }

    const input = parsed.data;
    const hash = requestHash({
      collectorId: collector.id,
      collectorVersion: collector.version,
      input,
    });

    // 2. Cache. O armazenamento de snapshots **é** o cache — um segundo cache
    //    poderia discordar dele.
    if (options.force !== true && collector.ttlMs > 0) {
      const notBefore = new Date(startedAt.getTime() - collector.ttlMs);
      const fresh = await this.deps.sink.findFresh(hash, notBefore);

      if (fresh !== undefined) {
        return this.finish(collector, hash, {
          outcome: 'CACHE_HIT',
          startedAt,
          snapshot: fresh,
          attempts: 0,
          bytes: 0,
        });
      }
    }

    const spec = collector.request(input);

    /*
     * 2b. A trava de somente-leitura, antes de qualquer rede.
     *
     * Mora aqui e não no registry porque o método sai de `request(input)` — é
     * decidido por chamada, não declarado na definição —, e porque este é o
     * ponto por onde **toda** coleta passa. Um coletor que só use `POST` para
     * certas entradas não escaparia.
     *
     * A lista está vazia por decisão, não por esquecimento: ver o comentário em
     * `SAFE_POST_COLLECTORS`.
     */
    if (spec.method !== 'GET' && !SAFE_POST_COLLECTORS.includes(collector.id)) {
      throw new WriteMethodBlockedError(collector.id, spec.method);
    }

    let attempts = 0;
    let lastError: unknown;

    while (attempts < this.retry.attempts) {
      attempts += 1;

      // 3. Fila serial por site, com o intervalo mínimo do perfil.
      await this.limiter.acquire(collector.site);

      try {
        const body = await this.deps.client.send(collector.site, spec);

        // 4. Validação estrita. Campo renomeado pela fonte vira erro alto, e
        //    não `undefined` que vira `NaN` que vira número errado num dossiê.
        const validated = collector.payload.safeParse(body);

        if (!validated.success) {
          return await this.saveContractError(collector, hash, spec, body, {
            startedAt,
            attempts,
            reason: describeZodError(validated.error),
          });
        }

        /*
         * Duas redações, e a ordem importa.
         *
         * `redactSecrets` tira credencial de resposta em texto; o `redact` do
         * coletor tira identidade que a rota entrega junto do dado. A segunda
         * roda sobre o valor **já validado**, porque só faz sentido remover
         * campo de um payload cuja forma se conhece.
         */
        const payload = redactPayload(
          collector.redact === undefined ? body : collector.redact(validated.data),
        );
        const bytes = byteLength(payload);

        const snapshot = await this.deps.sink.save({
          collectorId: collector.id,
          collectorVersion: collector.version,
          site: collector.site,
          requestHash: hash,
          status: 'OK',
          fetchedAt: this.deps.now(),
          request: spec,
          payload,
          bytes,
        });

        return this.finish(collector, hash, {
          outcome: 'OK',
          startedAt,
          snapshot,
          attempts,
          bytes,
        });
      } catch (error) {
        const status = error instanceof SourceHttpError ? error.status : undefined;

        /*
         * 401 e 403 viram `SessionExpiredError`, e param aqui.
         *
         * É a tradução que faz o resto do sistema funcionar: sem ela, uma
         * sessão vencida chega às bordas como erro genérico, e o código de
         * saída 2 e o aviso de credencial nunca disparam.
         * Repetir também não ajudaria — a credencial não melhora sozinha, e
         * cada tentativa só gasta o intervalo do site.
         */
        lastError =
          SESSION_STATUS(status) || error instanceof SessionExpiredError
            ? new SessionExpiredError([collector.site])
            : error;

        if (lastError instanceof SessionExpiredError) break;

        const isLast = attempts >= this.retry.attempts;

        if (!RETRYABLE_STATUS(status) && !isNetworkError(error)) break;
        if (isLast) break;

        await this.sleep(this.backoffMs(attempts));
      }
    }

    await this.saveRun(collector, hash, {
      outcome: 'FAILED',
      startedAt,
      attempts,
      bytes: 0,
      snapshotId: undefined,
      error: messageOf(lastError),
    });

    throw lastError;
  }

  /**
   * Espera exponencial, limitada pelo teto.
   *
   * Sem `jitter` de propósito: a coleta é serial por site, então não há um
   * enxame de clientes para dessincronizar — só este processo, esperando.
   */
  private backoffMs(attempt: number): number {
    return Math.min(this.retry.baseDelayMs * 2 ** (attempt - 1), this.retry.maxDelayMs);
  }

  private async saveContractError<Input, Payload>(
    collector: CollectorDefinition<Input, Payload>,
    hash: string,
    spec: ReturnType<CollectorDefinition<Input, Payload>['request']>,
    body: unknown,
    context: { startedAt: Date; attempts: number; reason: string },
  ): Promise<never> {
    const payload = redactPayload(body);
    const reason = redactSecrets(context.reason);

    const snapshot = await this.deps.sink.save({
      collectorId: collector.id,
      collectorVersion: collector.version,
      site: collector.site,
      requestHash: hash,
      status: 'CONTRACT_ERROR',
      fetchedAt: this.deps.now(),
      request: spec,
      payload,
      bytes: byteLength(payload),
      contractError: reason,
    });

    await this.saveRun(collector, hash, {
      outcome: 'CONTRACT_ERROR',
      startedAt: context.startedAt,
      attempts: context.attempts,
      bytes: byteLength(payload),
      snapshotId: snapshot.id,
      error: reason,
    });

    throw new PayloadContractError(collector.id, reason, snapshot.id);
  }

  private async finish(
    collector: AnyCollector,
    hash: string,
    context: {
      outcome: RunOutcome;
      startedAt: Date;
      snapshot: SnapshotRef;
      attempts: number;
      bytes: number;
    },
  ): Promise<CollectionResult> {
    await this.saveRun(collector, hash, {
      outcome: context.outcome,
      startedAt: context.startedAt,
      attempts: context.attempts,
      bytes: context.bytes,
      snapshotId: context.snapshot.id,
      error: undefined,
    });

    return {
      collectorId: collector.id,
      outcome: context.outcome,
      snapshot: context.snapshot,
      durationMs: this.deps.now().getTime() - context.startedAt.getTime(),
      attempts: context.attempts,
    };
  }

  private async saveRun(
    collector: AnyCollector,
    hash: string,
    context: {
      outcome: RunOutcome;
      startedAt: Date;
      attempts: number;
      bytes: number;
      snapshotId: string | undefined;
      error: string | undefined;
    },
  ): Promise<void> {
    const run: CollectorRun = {
      collectorId: collector.id,
      collectorVersion: collector.version,
      site: collector.site,
      requestHash: hash,
      outcome: context.outcome,
      startedAt: context.startedAt,
      durationMs: this.deps.now().getTime() - context.startedAt.getTime(),
      bytes: context.bytes,
      attempts: context.attempts,
      snapshotId: context.snapshotId,
      error: context.error === undefined ? undefined : redactSecrets(context.error),
    };

    await this.deps.sink.saveRun(run);
  }
}

/**
 * Redige o corpo antes de persistir.
 *
 * Só texto passa pelo redator: um JSON já validado tem forma conhecida, e
 * reserializá-lo para aplicar regex custaria caro e arriscaria alterar números.
 * Respostas em texto — HTML, CSV — podem carregar e-mail e cookie no corpo.
 */
function redactPayload(body: unknown): unknown {
  return typeof body === 'string' ? redactSecrets(body) : body;
}

function byteLength(payload: unknown): number {
  return Buffer.byteLength(typeof payload === 'string' ? payload : JSON.stringify(payload) ?? '');
}

function isNetworkError(error: unknown): boolean {
  // `SourceHttpError` sem status é falha de transporte ou timeout: vale repetir.
  return error instanceof SourceHttpError && error.status === undefined;
}

function messageOf(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

function describeZodError(error: { issues: readonly { path: PropertyKey[]; message: string }[] }): string {
  return error.issues
    .map((issue) => `${issue.path.join('.') || '(raiz)'}: ${issue.message}`)
    .join('; ');
}
