import { defaultChecks, runDiagnostics } from '@br-a-vera/composition';

import { httpStatusFor } from '@/lib/health';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/**
 * O mesmo relatório do `bravera doctor --json`, pelo HTTP.
 *
 * O corpo é o `DiagnosticReport` sem envelope: quem consome do terminal com
 * `curl | jq` recebe exatamente o que o CLI imprime.
 */
export async function GET(): Promise<Response> {
  const report = await runDiagnostics(defaultChecks());

  return Response.json(report, { status: httpStatusFor(report.status) });
}
