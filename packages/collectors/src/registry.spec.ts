import { describe, expect, it } from 'vitest';

import {
  CollectorNotFoundError,
  DuplicateCollectorError,
  InvalidCollectorError,
} from './errors';
import { ALL_COLLECTORS, CollectorRegistry, createCollectorRegistry } from './registry';
import { CollectorFakeBuilder } from './testing/collector-fake-builder';
import { FAKE_SITE_PROFILES } from './testing/site-profiles-fake';

const aCollector = () => CollectorFakeBuilder.aCollector();

describe('CollectorRegistry — registro', () => {
  it('guarda e devolve pelo id', () => {
    const collector = aCollector().build();
    const registry = new CollectorRegistry(FAKE_SITE_PROFILES).register(collector);

    expect(registry.get('teste.fonte-chave.registros')).toBe(collector);
    expect(registry.has('teste.fonte-chave.registros')).toBe(true);
    expect(registry.size).toBe(1);
  });

  it('recusa id duplicado', () => {
    // Dois coletores sob o mesmo id gravariam snapshots com a mesma
    // procedência. Descobrir depois é descobrir com o dado já no banco.
    const registry = new CollectorRegistry(FAKE_SITE_PROFILES).register(aCollector().build());

    expect(() => registry.register(aCollector().build())).toThrow(DuplicateCollectorError);
  });

  it('id desconhecido lança dizendo o que existe', () => {
    const registry = new CollectorRegistry(FAKE_SITE_PROFILES).register(aCollector().build());

    expect(() => registry.get('teste.fonte-chave.inexistente')).toThrow(CollectorNotFoundError);
    expect(() => registry.get('teste.fonte-chave.inexistente')).toThrow('teste.fonte-chave.registros');
  });

  it('registro é encadeável e aceita vários de uma vez', () => {
    const registry = new CollectorRegistry(FAKE_SITE_PROFILES).register(
      aCollector().withId('teste.fonte-chave.registros').build(),
      aCollector().withId('teste.fonte-chave.votacoes').build(),
    );

    expect(registry.size).toBe(2);
  });
});

describe('CollectorRegistry — invariantes da definição', () => {
  it.each([
    ['registros', 'sem os três segmentos'],
    ['teste.fonte-chave', 'com dois segmentos'],
    ['teste.fonte-chave.registros.extra', 'com quatro segmentos'],
    ['TESTE.fonte-chave.registros', 'com maiúscula'],
    ['teste.fonte-chave.despesas_gabinete', 'com underscore em vez de hífen'],
  ])('recusa o id %s (%s)', (id) => {
    expect(() => new CollectorRegistry(FAKE_SITE_PROFILES).register(aCollector().withId(id).build())).toThrow(
      InvalidCollectorError,
    );
  });

  it('aceita hífen dentro do segmento', () => {
    const registry = new CollectorRegistry(FAKE_SITE_PROFILES).register(
      aCollector().withId('teste.fonte-chave.despesas-gabinete').build(),
    );

    expect(registry.has('teste.fonte-chave.despesas-gabinete')).toBe(true);
  });

  it('recusa site sem perfil', () => {
    // Um coletor de uma fonte sem perfil quebraria na primeira coleta; aqui
    // quebra no boot, dizendo o que falta.
    expect(() =>
      new CollectorRegistry(FAKE_SITE_PROFILES).register(
        aCollector().withId('teste.sem-perfil.registros').withSite('sem-perfil').build(),
      ),
    ).toThrow(/não tem perfil/);
  });

  it('recusa quando o site do id não bate com o campo site', () => {
    // Compila, coleta do host errado, e só aparece como dado estranho semanas
    // depois. É o erro mais barato de pegar aqui.
    expect(() =>
      new CollectorRegistry(FAKE_SITE_PROFILES).register(
        aCollector().withId('teste.fonte-chave.registros').withSite('fonte-token').build(),
      ),
    ).toThrow(/não bate com o campo site/);
  });

  it.each([0, -1, 1.5])('recusa versão %s', (version) => {
    expect(() =>
      new CollectorRegistry(FAKE_SITE_PROFILES).register(aCollector().withVersion(version).build()),
    ).toThrow(/versão precisa ser um inteiro/);
  });

  it('recusa ttl negativo, mas aceita zero', () => {
    expect(() => new CollectorRegistry(FAKE_SITE_PROFILES).register(aCollector().withTtlMs(-1).build())).toThrow(
      InvalidCollectorError,
    );

    // `0` é legítimo: significa "sempre buscar de novo".
    expect(new CollectorRegistry(FAKE_SITE_PROFILES).register(aCollector().withTtlMs(0).build()).size).toBe(1);
  });

  it('recusa produces vazio, mas aceita QUALITATIVE', () => {
    expect(() => new CollectorRegistry(FAKE_SITE_PROFILES).register(aCollector().withProduces([]).build())).toThrow(
      /QUALITATIVE/,
    );

    expect(
      new CollectorRegistry(FAKE_SITE_PROFILES).register(aCollector().withProduces('QUALITATIVE').build()).size,
    ).toBe(1);
  });
});

describe('CollectorRegistry — autenticação x site', () => {
  it('aceita NONE mesmo em site autenticado', () => {
    // Rota pública em host autenticado existe. Pedir menos é permitido.
    const registry = new CollectorRegistry(FAKE_SITE_PROFILES).register(aCollector().withAuth('NONE').build());

    expect(registry.size).toBe(1);
  });

  it('recusa autenticação de outro site', () => {
    expect(() =>
      new CollectorRegistry(FAKE_SITE_PROFILES).register(aCollector().withAuth('BEARER').build()),
    ).toThrow(/autentica por "API_KEY"/);
  });

  it('recusa exigir autenticação em site aberto', () => {
    expect(() =>
      new CollectorRegistry(FAKE_SITE_PROFILES).register(
        aCollector()
          .withId('teste.fonte-aberta.termos')
          .withSite('fonte-aberta')
          .withAuth('BEARER')
          .build(),
      ),
    ).toThrow(InvalidCollectorError);
  });
});

describe('CollectorRegistry — consulta', () => {
  const registry = new CollectorRegistry(FAKE_SITE_PROFILES).register(
    aCollector().withId('teste.fonte-chave.votacoes').build(),
    aCollector().withId('teste.fonte-chave.registros').build(),
    aCollector()
      .withId('teste.fonte-token.mandatos')
      .withSite('fonte-token')
      .withAuth('BEARER')
      .build(),
  );

  it('lista em ordem de id, não de registro', () => {
    // A saída do `doctor` e dos planos de coleta precisa ser estável.
    expect(registry.ids()).toEqual([
      'teste.fonte-chave.registros',
      'teste.fonte-chave.votacoes',
      'teste.fonte-token.mandatos',
    ]);
  });

  it('filtra por site', () => {
    expect(registry.bySite('fonte-chave')).toHaveLength(2);
    expect(registry.bySite('fonte-cookie')).toHaveLength(0);
  });

  it('filtra por escopo', () => {
    expect(registry.byScope('SUBJECT')).toHaveLength(3);
    expect(registry.byScope('GLOBAL')).toHaveLength(0);
  });
});

describe('createCollectorRegistry', () => {
  it('o catálogo padrão nasce vazio', () => {
    // `ALL_COLLECTORS` é o ponto de extensão único: acrescentar coletor é
    // editar aquela linha, e o registry, o `doctor` e o runner enxergam
    // sozinhos. Nenhuma fonte do domínio foi escolhida ainda.
    expect(ALL_COLLECTORS).toEqual([]);
    expect(createCollectorRegistry().size).toBe(0);
  });

  it('toda definição registrada por padrão passa na validação', () => {
    // Um coletor mal declarado quebra aqui, no boot, e não na primeira coleta
    // noturna — quando o sintoma seria um snapshot faltando e ninguém olhando.
    expect(() => createCollectorRegistry()).not.toThrow();
  });

  it('aceita uma lista e uma tabela de perfis próprias', () => {
    expect(createCollectorRegistry([aCollector().build()], FAKE_SITE_PROFILES).size).toBe(1);
  });
});
