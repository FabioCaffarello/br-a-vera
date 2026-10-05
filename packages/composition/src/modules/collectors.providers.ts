import { HttpClient } from '@br-a-vera/collectors/http/client';
import { CredentialStore } from '@br-a-vera/collectors/http/credentials';
import { createCollectorRegistry } from '@br-a-vera/collectors/registry';
import { loadSiteProfiles } from '@br-a-vera/collectors/sites';

import type { AnyProvider } from '../container/provider';
import { provideFactory, provideValue } from '../container/provider';
import { TOKENS } from '../tokens';

/**
 * Providers da coleta.
 *
 * O ambiente é lido aqui, no composition root: `packages/collectors` recebe os
 * perfis prontos, do mesmo jeito que `packages/core` recebe a URL do banco.
 *
 * Falta o `CollectorRunner`, e a falta é honesta: ele exige um `ISnapshotSink`,
 * e quem implementa o sink é o contexto de `packages/core` que guardar os
 * snapshots — que ainda não existe.
 */
export function collectorsProviders(input: { env: NodeJS.ProcessEnv }): readonly AnyProvider[] {
  return [
    provideValue(TOKENS.siteProfiles, loadSiteProfiles(input.env)),
    provideValue(TOKENS.credentialStore, new CredentialStore()),
    provideFactory(
      TOKENS.httpClient,
      [TOKENS.siteProfiles, TOKENS.credentialStore],
      (profiles, credentials) => new HttpClient({ profiles, credentials }),
    ),
    provideFactory(TOKENS.collectorRegistry, [TOKENS.siteProfiles], (profiles) =>
      createCollectorRegistry(undefined, profiles),
    ),
  ];
}
