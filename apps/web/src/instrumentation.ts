/**
 * Ponto de entrada do boot do Next. O `register()` roda uma vez, antes da
 * primeira requisição.
 *
 * O import é dinâmico e vem depois da checagem de runtime: este arquivo é
 * carregado em **todos** os runtimes, inclusive no Edge, e o bootstrap arrasta
 * `node:fs`, o libsql e o `server-only`. Um import estático no topo quebraria o
 * build do Edge por dependência que não existe lá.
 */
export async function register(): Promise<void> {
  if (process.env['NEXT_RUNTIME'] !== 'nodejs') return;

  const { bootstrap } = await import('./lib/server/bootstrap');
  const report = await bootstrap();

  // eslint-disable-next-line no-console -- boot do servidor: é a única saída que existe aqui.
  console.log(
    `br-a-vera ${report.appVersion} — ${report.databaseUrl}` +
      (report.migrationsApplied > 0 ? ` (${report.migrationsApplied} migration(s) aplicada(s))` : ''),
  );
}
