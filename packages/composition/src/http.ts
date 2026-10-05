import { HttpClient, type FetchLike } from '@br-a-vera/collectors/http/client';
import { CredentialStore } from '@br-a-vera/collectors/http/credentials';
import { loadSiteProfiles } from '@br-a-vera/collectors/sites';

/**
 * Monta o cliente HTTP da coleta.
 *
 * Fica no composition root porque é ele quem lê o ambiente — `packages/collectors`
 * recebe os perfis prontos, do mesmo jeito que `packages/core` recebe a URL do
 * banco.
 *
 * Existe fora do container de propósito: um comando que só fala com a fonte não
 * precisa do banco, e `createContainer` abre a conexão — criaria
 * `data/bravera.db` sem que ninguém tenha pedido. O container monta o cliente
 * com as mesmas peças.
 */
export function createHttpClient(
  env: NodeJS.ProcessEnv = process.env,
  options: { fetchImpl?: FetchLike } = {},
): HttpClient {
  return new HttpClient({
    profiles: loadSiteProfiles(env),
    credentials: new CredentialStore(),
    ...(options.fetchImpl === undefined ? {} : { fetchImpl: options.fetchImpl }),
  });
}
