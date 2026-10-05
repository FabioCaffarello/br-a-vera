import type {
  CollectorRun,
  ISnapshotSink,
  SnapshotRecord,
  SnapshotRef,
} from '../runner/snapshot';

/**
 * `ISnapshotSink` em memória.
 *
 * Existe porque `packages/collectors` não conhece o banco: sem um dublê, o
 * runner não teria como ser exercitado dentro do próprio pacote. Guarda
 * os registros inteiros para que o teste verifique **o que** foi persistido, e
 * não só que algo foi.
 */
export class InMemorySnapshotSink implements ISnapshotSink {
  readonly snapshots: SnapshotRecord[] = [];
  readonly runs: CollectorRun[] = [];

  private sequence = 0;

  async save(record: SnapshotRecord): Promise<SnapshotRef> {
    this.snapshots.push(record);
    this.sequence += 1;

    return {
      id: `snap-${this.sequence}`,
      requestHash: record.requestHash,
      fetchedAt: record.fetchedAt,
      status: record.status,
    };
  }

  /**
   * Só snapshot `OK` serve de cache.
   *
   * Um `CONTRACT_ERROR` guardado é evidência do que a fonte mudou, não resposta
   * à pergunta — servi-lo do cache esconderia a quebra até o TTL vencer.
   */
  async findFresh(requestHash: string, notBefore: Date): Promise<SnapshotRef | undefined> {
    for (let index = this.snapshots.length - 1; index >= 0; index -= 1) {
      const record = this.snapshots[index];

      if (
        record !== undefined &&
        record.requestHash === requestHash &&
        record.status === 'OK' &&
        record.fetchedAt >= notBefore
      ) {
        return {
          id: `snap-${index + 1}`,
          requestHash: record.requestHash,
          fetchedAt: record.fetchedAt,
          status: record.status,
        };
      }
    }

    return undefined;
  }

  async saveRun(run: CollectorRun): Promise<void> {
    this.runs.push(run);
  }

  get lastRun(): CollectorRun | undefined {
    return this.runs[this.runs.length - 1];
  }
}
