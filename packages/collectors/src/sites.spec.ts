import { describe, expect, it } from 'vitest';

import { SiteConfigError } from './errors';
import { DEFAULT_SITE_PROFILES, loadSiteProfiles, siteEnvName, TIMEOUT_ENV } from './sites';
import { FAKE_SITE_PROFILES } from './testing/site-profiles-fake';

describe('perfis padrão', () => {
  it('a chave do mapa é o id do perfil', () => {
    // Um perfil sob a chave errada faria o coletor sair pelo host errado, com a
    // credencial errada.
    for (const [key, profile] of Object.entries(DEFAULT_SITE_PROFILES)) {
      expect(profile.id).toBe(key);
    }
  });

  it.each(Object.values(DEFAULT_SITE_PROFILES))('$id tem perfil coerente', (profile) => {
    expect(profile.baseUrl).toMatch(/^https:\/\//);
    expect(profile.origin).toMatch(/^https:\/\//);
    expect(profile.timeoutMs).toBeGreaterThan(0);
    expect(profile.minIntervalMs).toBeGreaterThan(0);
    expect(profile.accept.json).not.toBe('');
    expect(profile.accept.text).not.toBe('');
  });
});

describe('siteEnvName', () => {
  it('maiúsculas, com hífen trocado por sublinhado', () => {
    expect(siteEnvName('tse-dados', 'BASE_URL')).toBe('BRAVERA_SITE_TSE_DADOS_BASE_URL');
    expect(siteEnvName('camara', 'ORIGIN')).toBe('BRAVERA_SITE_CAMARA_ORIGIN');
  });
});

describe('loadSiteProfiles', () => {
  it('sem ambiente, devolve os perfis como vieram', () => {
    expect(loadSiteProfiles({}, FAKE_SITE_PROFILES)).toEqual(FAKE_SITE_PROFILES);
  });

  it('sem perfis, devolve a tabela padrão', () => {
    expect(loadSiteProfiles({})).toEqual(DEFAULT_SITE_PROFILES);
  });

  it('sobrepõe baseUrl e origin por site', () => {
    const profiles = loadSiteProfiles(
      {
        BRAVERA_SITE_FONTE_CHAVE_BASE_URL: 'https://api.example.test',
        BRAVERA_SITE_FONTE_CHAVE_ORIGIN: 'https://origin.example.test',
      },
      FAKE_SITE_PROFILES,
    );

    expect(profiles['fonte-chave']).toMatchObject({
      baseUrl: 'https://api.example.test',
      origin: 'https://origin.example.test',
    });
    // Um site sobreposto não mexe nos outros.
    expect(profiles['fonte-aberta']).toEqual(FAKE_SITE_PROFILES['fonte-aberta']);
  });

  it('o que descreve o host não é configurável', () => {
    // `accept`, headers de browser e credencial descrevem o que o host exige.
    // Torná-los ajustáveis convidaria a "resolver" um 403 mexendo em variável
    // de ambiente em vez de entender a mudança na fonte.
    const original = FAKE_SITE_PROFILES['fonte-cookie'];
    const profiles = loadSiteProfiles(
      { BRAVERA_SITE_FONTE_COOKIE_BASE_URL: 'https://x.example.test' },
      FAKE_SITE_PROFILES,
    );

    expect(profiles['fonte-cookie']?.accept).toEqual(original.accept);
    expect(profiles['fonte-cookie']?.browser).toEqual(original.browser);
    expect(profiles['fonte-cookie']?.auth).toBe(original.auth);
  });

  it('o timeout vale para todos os sites', () => {
    const profiles = loadSiteProfiles({ [TIMEOUT_ENV]: '5000' }, FAKE_SITE_PROFILES);

    for (const profile of Object.values(profiles)) {
      expect(profile.timeoutMs).toBe(5_000);
    }
  });

  it('valor em branco é o mesmo que não definir', () => {
    expect(
      loadSiteProfiles({ BRAVERA_SITE_FONTE_CHAVE_BASE_URL: '   ' }, FAKE_SITE_PROFILES),
    ).toEqual(FAKE_SITE_PROFILES);
  });

  it.each([
    ['URL malformada', { BRAVERA_SITE_FONTE_CHAVE_BASE_URL: 'nao-e-url' }],
    ['timeout não numérico', { [TIMEOUT_ENV]: 'depressa' }],
    ['timeout zero', { [TIMEOUT_ENV]: '0' }],
  ])('recusa %s dizendo qual variável', (_name, env) => {
    // Falhar no boot com o nome da variável é melhor que sair chamando um host
    // que não existe e culpar a rede.
    expect(() => loadSiteProfiles(env, FAKE_SITE_PROFILES)).toThrow(SiteConfigError);
  });
});
