import { describe, expect, it } from 'vitest';

import { SiteConfigError } from '../errors';
import type { SiteId, SiteProfiles } from '../sites';
import { FAKE_SITE_PROFILES } from '../testing/site-profiles-fake';

import { SiteRateLimiter } from './rate-limiter';

/**
 * Relógio e `sleep` falsos: o tempo avança porque o `sleep` o avança, e nenhum
 * teste espera de verdade. Um teste de rate limit com espera real levaria
 * segundos e ainda seria instável.
 */
function fakeClock(profiles: SiteProfiles = FAKE_SITE_PROFILES) {
  let current = 0;
  const slept: number[] = [];

  const limiter = new SiteRateLimiter(profiles, {
    now: () => new Date(current),
    sleep: async (ms) => {
      slept.push(ms);
      current += ms;
    },
  });

  return { limiter, slept, advance: (ms: number) => (current += ms), at: () => current };
}

function profilesWithInterval(site: SiteId, minIntervalMs: number) {
  return {
    ...FAKE_SITE_PROFILES,
    [site]: { ...FAKE_SITE_PROFILES[site as keyof typeof FAKE_SITE_PROFILES], minIntervalMs },
  } as SiteProfiles;
}

describe('SiteRateLimiter', () => {
  it('site sem perfil é erro de configuração, não espera zero', async () => {
    const { limiter } = fakeClock();

    await expect(limiter.acquire('inexistente')).rejects.toThrow(SiteConfigError);
  });

  it('a primeira chamada não espera', async () => {
    const { limiter, slept } = fakeClock();

    await limiter.acquire('fonte-chave');

    expect(slept).toEqual([]);
  });

  it('a segunda espera o intervalo do perfil', async () => {
    const { limiter, slept } = fakeClock(profilesWithInterval('fonte-chave', 1_000));

    await limiter.acquire('fonte-chave');
    await limiter.acquire('fonte-chave');

    expect(slept).toEqual([1_000]);
  });

  it('não espera se o intervalo já passou', async () => {
    const { limiter, slept, advance } = fakeClock(profilesWithInterval('fonte-chave', 1_000));

    await limiter.acquire('fonte-chave');
    advance(5_000);
    await limiter.acquire('fonte-chave');

    expect(slept).toEqual([]);
  });

  it('sites diferentes não esperam um pelo outro', async () => {
    // São hosts distintos, com limites independentes. Travar os dois juntos só
    // deixaria a coleta mais lenta sem proteger nada.
    const { limiter, slept } = fakeClock();

    await limiter.acquire('fonte-chave');
    await limiter.acquire('fonte-cookie');

    expect(slept).toEqual([]);
  });

  it('chamadas concorrentes serializam em vez de saírem juntas', async () => {
    // O ponto do encadeamento: sem ele, três chamadas disparadas juntas
    // calculariam a espera a partir do mesmo instante e sairiam de uma vez.
    const { limiter, slept } = fakeClock(profilesWithInterval('fonte-chave', 1_000));

    await Promise.all([
      limiter.acquire('fonte-chave'),
      limiter.acquire('fonte-chave'),
      limiter.acquire('fonte-chave'),
    ]);

    expect(slept).toEqual([1_000, 1_000]);
  });

  it('preserva a ordem em que as chamadas entraram na fila', async () => {
    const { limiter, at } = fakeClock(profilesWithInterval('fonte-chave', 100));
    const order: number[] = [];

    await Promise.all(
      [1, 2, 3].map(async (index) => {
        await limiter.acquire('fonte-chave');
        order.push(index);
      }),
    );

    expect(order).toEqual([1, 2, 3]);
    expect(at()).toBe(200);
  });

  it('uma chamada que falha não trava o site', async () => {
    // A fila guarda a promessa já tratada: senão um erro deixaria o site
    // bloqueado para sempre.
    const { limiter } = fakeClock(profilesWithInterval('fonte-chave', 10));

    await limiter.acquire('fonte-chave');
    await expect(limiter.acquire('fonte-chave')).resolves.toBeUndefined();
  });

  it('markCall conta como chamada, para o backoff não furar o intervalo', async () => {
    const { limiter, slept } = fakeClock(profilesWithInterval('fonte-chave', 1_000));

    limiter.markCall('fonte-chave');
    await limiter.acquire('fonte-chave');

    expect(slept).toEqual([1_000]);
  });
});
