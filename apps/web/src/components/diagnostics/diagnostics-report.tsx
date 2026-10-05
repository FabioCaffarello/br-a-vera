// Pelos subpaths, e não pelo barrel: o barrel de `@br-a-vera/composition`
// carrega o container e a conexão do banco junto, e componente não monta
// dependência. A regra `componente-nao-alcanca-o-container` enforça isso.
import type { DiagnosticReport } from '@br-a-vera/composition/diagnostics/check';
import {
  STATUS_LABEL,
  STATUS_SYMBOL,
  summaryLine,
} from '@br-a-vera/composition/diagnostics/format';

import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { cn } from '@/lib/utils';
import { STATUS_CLASS } from '@/lib/health';

/**
 * O relatório do `bravera doctor`, renderizado.
 *
 * Cada checagem aparece com o motivo ao lado — nunca só o veredito. É a mesma
 * regra que vale para qualquer conclusão do sistema: quem lê a tela precisa ver
 * o raciocínio, não apenas o resultado. Numa checagem `PENDING`, o motivo é
 * onde, no roadmap, ela é construída.
 */
export function DiagnosticsReport({ report }: { report: DiagnosticReport }) {
  return (
    <Card>
      <CardHeader>
        <div className="flex items-center justify-between gap-4">
          <CardTitle className="text-lg">Diagnóstico do ambiente</CardTitle>
          <Badge variant="outline" className={cn('gap-1.5', STATUS_CLASS[report.status])}>
            <span aria-hidden>{STATUS_SYMBOL[report.status]}</span>
            {STATUS_LABEL[report.status]}
          </Badge>
        </div>
        <CardDescription>
          O mesmo que <code className="font-mono">bravera doctor</code> reporta no terminal.
        </CardDescription>
      </CardHeader>

      <CardContent className="space-y-3">
        <ul className="divide-y divide-border">
          {report.checks.map((check) => (
            <li key={check.id} className="flex items-baseline gap-3 py-3">
              <span
                aria-hidden
                className={cn(
                  'flex size-5 shrink-0 items-center justify-center rounded-full border text-xs',
                  STATUS_CLASS[check.status],
                )}
              >
                {STATUS_SYMBOL[check.status]}
              </span>

              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-baseline gap-x-2">
                  <span className="font-medium">{check.title}</span>
                  <span className="sr-only">{STATUS_LABEL[check.status]}</span>
                  {check.plannedIn !== undefined && (
                    <Badge variant="secondary" className="font-mono text-[10px]">
                      {check.plannedIn}
                    </Badge>
                  )}
                </div>
                <p className="text-sm text-muted-foreground">{check.detail}</p>
              </div>
            </li>
          ))}
        </ul>

        <p className="text-sm text-muted-foreground">{summaryLine(report.summary)}</p>
      </CardContent>
    </Card>
  );
}
