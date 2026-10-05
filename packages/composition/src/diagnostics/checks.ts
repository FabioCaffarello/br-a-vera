import {
  createCollectorRegistry,
  type CollectorRegistry,
} from '@br-a-vera/collectors/registry';

import { WORKSPACE_PACKAGES } from '../packages';
import { APP_NAME, APP_VERSION } from '../version';

import type { DiagnosticCheck } from './check';
import { databaseCheck } from './database-check';

/**
 * Mínimo declarado em `engines.node` do package.json da raiz.
 * O `version.spec.ts` garante que os dois não divergem.
 */
export const MIN_NODE_VERSION = '20.18.0';

/** Compara `major.minor.patch`. Retorna <0, 0 ou >0. */
export function compareVersions(a: string, b: string): number {
  const parse = (version: string): number[] =>
    version
      .replace(/^v/, '')
      .split('.')
      .map((part) => Number.parseInt(part, 10) || 0);

  const left = parse(a);
  const right = parse(b);

  for (let index = 0; index < 3; index += 1) {
    const diff = (left[index] ?? 0) - (right[index] ?? 0);
    if (diff !== 0) return diff;
  }
  return 0;
}

export function runtimeCheck(nodeVersion: string = process.versions.node): DiagnosticCheck {
  return {
    id: 'runtime',
    title: 'Runtime',
    run: () => {
      const supported = compareVersions(nodeVersion, MIN_NODE_VERSION) >= 0;
      return supported
        ? { status: 'OK', detail: `Node v${nodeVersion} (mínimo ${MIN_NODE_VERSION})` }
        : {
            status: 'FAIL',
            detail: `Node v${nodeVersion} abaixo do mínimo ${MIN_NODE_VERSION}`,
          };
    },
  };
}

/**
 * Versão da aplicação.
 *
 * É a mesma que as migrations gravam em `schema_initialised_by`, então ver isto
 * aqui e o `db status` lá permite responder "esta base foi criada por qual
 * versão?" sem abrir o banco.
 */
export function appCheck(): DiagnosticCheck {
  return {
    id: 'app',
    title: 'Aplicação',
    run: () => ({ status: 'OK', detail: `${APP_NAME} ${APP_VERSION}` }),
  };
}

export function workspacesCheck(): DiagnosticCheck {
  return {
    id: 'workspaces',
    title: 'Workspaces',
    run: () => {
      if (WORKSPACE_PACKAGES.length === 0) {
        return {
          status: 'FAIL',
          detail: 'Nenhum pacote resolvido a partir do composition root',
        };
      }

      const names = WORKSPACE_PACKAGES.map((pkg) => pkg.name).join(', ');
      return {
        status: 'OK',
        detail: `${WORKSPACE_PACKAGES.length} pacotes: ${names}`,
      };
    },
  };
}

/**
 * Coletores registrados.
 *
 * Reporta `PENDING` enquanto o registry estiver vazio: ele existe, mas sem
 * definição nenhuma não há o que coletar — e chamar isso de `OK` seria dizer
 * que o subsistema funciona porque a prateleira foi construída.
 */
export function collectorsCheck(
  registry: CollectorRegistry = createCollectorRegistry(),
): DiagnosticCheck {
  return {
    id: 'collectors',
    title: 'Coletores',
    run: () => {
      if (registry.size === 0) {
        return {
          status: 'PENDING',
          plannedIn: 'roadmap',
          detail: 'Registry pronto; nenhuma fonte nem coletor registrado ainda',
        };
      }

      const sites = new Set(registry.list().map((collector) => collector.site));
      return {
        status: 'OK',
        detail: `${registry.size} coletores em ${sites.size} site(s)`,
      };
    },
  };
}

/**
 * As checagens padrão do diagnóstico.
 *
 * Uma lista só, consumida pelo `bravera doctor` e pela página `/health` — as
 * duas bordas precisam responder a mesma coisa sobre o mesmo ambiente. Se
 * divergissem, uma delas estaria mentindo.
 *
 * Um subsistema novo entra com uma linha aqui, e nenhuma das duas bordas muda.
 */
export function defaultChecks(env: NodeJS.ProcessEnv = process.env): readonly DiagnosticCheck[] {
  return [appCheck(), runtimeCheck(), workspacesCheck(), collectorsCheck(), databaseCheck(env)];
}
