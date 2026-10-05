import { describe, expect, it } from 'vitest';

import { createCollectorRegistry } from '@br-a-vera/collectors/registry';
import { CollectorFakeBuilder } from '@br-a-vera/collectors/testing/collector-fake-builder';
import { FAKE_SITE_PROFILES } from '@br-a-vera/collectors/testing/site-profiles-fake';

import { APP_VERSION } from '../version';

import {
  type DiagnosticCheck,
  pendingCheck,
  runDiagnostics,
} from './check';
import {
  appCheck,
  collectorsCheck,
  compareVersions,
  defaultChecks,
  MIN_NODE_VERSION,
  runtimeCheck,
} from './checks';

function check(id: string, status: 'OK' | 'WARN' | 'FAIL'): DiagnosticCheck {
  return { id, title: id, run: () => ({ status, detail: id }) };
}

describe('runDiagnostics', () => {
  it('preserva a ordem declarada das checagens', async () => {
    const report = await runDiagnostics([check('a', 'OK'), check('b', 'OK')]);
    expect(report.checks.map((item) => item.id)).toEqual(['a', 'b']);
  });

  it('uma falha contamina o status geral', async () => {
    const report = await runDiagnostics([check('a', 'OK'), check('b', 'FAIL')]);
    expect(report.status).toBe('FAIL');
  });

  it('aviso só prevalece se ninguém falhou', async () => {
    const report = await runDiagnostics([check('a', 'WARN'), check('b', 'OK')]);
    expect(report.status).toBe('WARN');
  });

  it('só pendências não é falha', async () => {
    const report = await runDiagnostics([
      pendingCheck({ id: 'x', title: 'X', plannedIn: 'roadmap', detail: '—' }),
    ]);
    expect(report.status).toBe('PENDING');
    expect(report.summary).toEqual({ ok: 0, warn: 0, fail: 0, pending: 1 });
  });
});

describe('compareVersions', () => {
  it.each([
    ['20.18.0', '20.18.0', 0],
    ['v26.3.0', '20.18.0', 1],
    ['20.17.9', '20.18.0', -1],
    ['21.0.0', '20.18.0', 1],
    ['20.18', '20.18.0', 0],
  ])('%s vs %s', (a, b, expected) => {
    expect(Math.sign(compareVersions(a, b))).toBe(expected);
  });
});

describe('collectorsCheck', () => {
  it('registry vazio é PENDING, apontando o roadmap', () => {
    // O registry existir não é o subsistema funcionar: sem definição não há o
    // que coletar. Chamar isso de OK seria dizer que a prateleira é o estoque.
    expect(collectorsCheck(createCollectorRegistry([])).run()).toMatchObject({
      status: 'PENDING',
      plannedIn: 'roadmap',
    });
  });

  it('com coletores, conta quantos e em quantos sites', () => {
    const registry = createCollectorRegistry(
      [
        CollectorFakeBuilder.aCollector().withId('teste.fonte-chave.registros').build(),
        CollectorFakeBuilder.aCollector()
          .withId('teste.fonte-token.mandatos')
          .withSite('fonte-token')
          .withAuth('BEARER')
          .build(),
      ],
      FAKE_SITE_PROFILES,
    );

    expect(collectorsCheck(registry).run()).toMatchObject({
      status: 'OK',
      detail: '2 coletores em 2 site(s)',
    });
  });
});

describe('appCheck', () => {
  it('reporta nome e versão da aplicação', () => {
    expect(appCheck().run()).toMatchObject({
      status: 'OK',
      detail: `br-a-vera ${APP_VERSION}`,
    });
  });
});

describe('defaultChecks', () => {
  it('cobre a fundação: aplicação, runtime, workspaces, coleta e banco', () => {
    // ⚠️ Esta lista é ordenada de propósito: o `doctor` imprime nesta ordem, e
    // uma checagem nova que entre no meio muda a saída que os dois consumidores
    // mostram.
    expect(defaultChecks().map((check) => check.id)).toEqual([
      'app',
      'runtime',
      'workspaces',
      'collectors',
      'database',
    ]);
  });
});

describe('runtimeCheck', () => {
  it('aceita a versão mínima', () => {
    expect(runtimeCheck(MIN_NODE_VERSION).run()).toMatchObject({ status: 'OK' });
  });

  it('reprova abaixo do mínimo', () => {
    expect(runtimeCheck('18.20.0').run()).toMatchObject({ status: 'FAIL' });
  });
});
