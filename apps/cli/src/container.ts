import { createContainer } from '@br-a-vera/composition';

export type AppContainer = Awaited<ReturnType<typeof createContainer>>;

/**
 * Abre o container, faz o trabalho e fecha.
 *
 * O `dispose` no `finally` é o que impede o processo de ficar pendurado: o
 * libsql mantém o descritor de arquivo aberto, e um CLI que não encerra a
 * conexão só sai quando o Node desiste.
 *
 * Mora aqui, e não em cada comando, para que nenhum comando monte o próprio
 * ciclo de vida do container. O relógio entra por parâmetro para os comandos
 * continuarem determinísticos: é o `TOKENS.clock` que data o que se grava e
 * mede o TTL de uma coleta.
 */
export async function withContainer(
  deps: { readonly now: () => Date },
  work: (container: AppContainer) => Promise<void>,
): Promise<void> {
  const container = await createContainer({ clock: { now: deps.now } });

  try {
    await work(container);
  } finally {
    await container.dispose();
  }
}
