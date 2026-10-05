import type { RequestSpec } from '../collector';
import type { SiteId } from '../sites';

/**
 * O contrato de saída da camada de coleta — o único.
 *
 * `packages/collectors` **não conhece o banco**
 * ([ADR-0008](../../../../docs/adr/0008-coletores-como-folha.md)). Quem implementa
 * o sink é o contexto de `packages/core` que guardar os snapshots; até ele
 * existir, o runner é exercitado com o sink em memória de `testing/`.
 *
 * O que atravessa esta fronteira é **payload cru**, não fato de domínio.
 * Traduzir para o vocabulário do domínio, com procedência, é trabalho do
 * normalizador, do outro lado.
 */

/**
 * `CONTRACT_ERROR` é snapshot, não ausência de snapshot.
 *
 * Quando a fonte muda a forma de uma resposta, o corpo cru é justamente a prova
 * do que mudou. Descartá-lo deixaria o sistema sabendo que algo quebrou e sem o
 * material para descobrir o quê.
 */
export type SnapshotStatus = 'OK' | 'CONTRACT_ERROR';

export interface SnapshotRecord {
  readonly collectorId: string;
  readonly collectorVersion: number;
  readonly site: SiteId;
  readonly requestHash: string;
  readonly status: SnapshotStatus;
  readonly fetchedAt: Date;
  /** A requisição que produziu isto. Sem segredo: credencial vive em header. */
  readonly request: RequestSpec;
  /** Corpo cru, já redigido. */
  readonly payload: unknown;
  readonly bytes: number;
  /** Em `CONTRACT_ERROR`, o que o schema recusou. */
  readonly contractError?: string;
}

export interface SnapshotRef {
  readonly id: string;
  readonly requestHash: string;
  readonly fetchedAt: Date;
  readonly status: SnapshotStatus;
}

/** Como a execução terminou. É dado persistido, não linha de log. */
export type RunOutcome = 'OK' | 'CACHE_HIT' | 'CONTRACT_ERROR' | 'FAILED';

export interface CollectorRun {
  readonly collectorId: string;
  readonly collectorVersion: number;
  readonly site: SiteId;
  readonly requestHash: string;
  readonly outcome: RunOutcome;
  readonly startedAt: Date;
  readonly durationMs: number;
  readonly bytes: number;
  /** Tentativas até desistir ou conseguir. `1` quando não houve retry. */
  readonly attempts: number;
  readonly snapshotId: string | undefined;
  /** Mensagem já redigida, quando `FAILED` ou `CONTRACT_ERROR`. */
  readonly error: string | undefined;
}

export interface ISnapshotSink {
  save(record: SnapshotRecord): Promise<SnapshotRef>;

  /**
   * O snapshot `OK` mais recente deste `requestHash`, se ainda estiver dentro
   * da validade. É o cache: o armazenamento de snapshots **é** o cache, porque
   * um segundo cache poderia discordar dele.
   *
   * `notBefore` é calculado pelo runner a partir do `ttlMs` do coletor — a
   * política de validade é do coletor, não do sink.
   */
  findFresh(requestHash: string, notBefore: Date): Promise<SnapshotRef | undefined>;

  /**
   * Registra a execução, inclusive as que falharam.
   *
   * Observabilidade da coleta é dado, não log: é assim que se responde o que
   * rodou, quando e quanto demorou.
   */
  saveRun(run: CollectorRun): Promise<void>;
}
