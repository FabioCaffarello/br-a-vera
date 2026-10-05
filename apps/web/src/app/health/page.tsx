import { defaultChecks, runDiagnostics } from '@br-a-vera/composition';
import type { Metadata } from 'next';

import { DiagnosticsReport } from '@/components/diagnostics/diagnostics-report';

/** Toca o SQLite e o `process.versions`: nada disso existe no runtime Edge. */
export const runtime = 'nodejs';

/** Diagnóstico é do instante em que é pedido; cache aqui seria mentira. */
export const dynamic = 'force-dynamic';

export const metadata: Metadata = { title: 'Diagnóstico · br-a-vera' };

export default async function HealthPage() {
  const report = await runDiagnostics(defaultChecks());

  return (
    <div className="space-y-6">
      <div className="space-y-2">
        <h1 className="text-2xl font-semibold tracking-tight">Diagnóstico</h1>
        <p className="text-muted-foreground">
          Aplicação, runtime, workspaces, coleta e banco. A versão em JSON está em{' '}
          <code className="font-mono">/api/health</code>.
        </p>
      </div>

      <DiagnosticsReport report={report} />
    </div>
  );
}
