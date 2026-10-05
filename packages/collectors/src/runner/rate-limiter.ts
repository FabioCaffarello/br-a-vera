import { SiteConfigError } from '../errors';
import type { SiteId, SiteProfiles } from '../sites';

export type Sleep = (ms: number) => Promise<void>;

export const realSleep: Sleep = (ms) =>
  new Promise((resolve) => {
    setTimeout(resolve, ms);
  });

/**
 * Fila serial por site, com intervalo mínimo entre chamadas.
 *
 * Serial e não paralela de propósito. A fonte é de outra pessoa: um coletor
 * apressado gera 429 para todo mundo — e pode custar o acesso de quem coleta.
 *
 * A serialização é **por site**: enquanto uma fonte espera o intervalo dela,
 * outra pode estar respondendo. São hosts diferentes, com limites
 * independentes, e travar os dois juntos só deixaria a coleta mais lenta sem
 * proteger nada.
 *
 * O intervalo sai do `minIntervalMs` de cada `SiteProfile`.
 */
export class SiteRateLimiter {
  /** Fila por site: cada `acquire` encadeia na anterior. */
  private readonly queues = new Map<SiteId, Promise<void>>();
  private readonly lastCallAt = new Map<SiteId, number>();

  constructor(
    private readonly profiles: SiteProfiles,
    private readonly deps: { now: () => Date; sleep: Sleep },
  ) {}

  /**
   * Resolve quando é a vez de chamar este site.
   *
   * O encadeamento em `queues` é o que garante a ordem: a próxima espera pela
   * anterior antes de começar a contar o próprio intervalo. Sem isso, dez
   * chamadas disparadas juntas calculariam a espera a partir do mesmo instante
   * e sairiam todas de uma vez.
   */
  async acquire(site: SiteId): Promise<void> {
    const previous = this.queues.get(site) ?? Promise.resolve();

    const turn = previous.then(async () => {
      const profile = this.profiles[site];
      if (profile === undefined) {
        throw new SiteConfigError(`Nenhum perfil para o site "${site}".`);
      }
      const minIntervalMs = profile.minIntervalMs;
      const last = this.lastCallAt.get(site);
      const now = this.deps.now().getTime();

      if (last !== undefined) {
        const waitMs = last + minIntervalMs - now;
        if (waitMs > 0) await this.deps.sleep(waitMs);
      }

      this.lastCallAt.set(site, this.deps.now().getTime());
    });

    // A fila guarda a promessa **resolvida**: um erro numa chamada não pode
    // travar o site para sempre.
    this.queues.set(
      site,
      turn.catch(() => undefined),
    );

    return turn;
  }

  /** Marca uma chamada feita por fora, para o backoff não furar o intervalo. */
  markCall(site: SiteId): void {
    this.lastCallAt.set(site, this.deps.now().getTime());
  }
}
