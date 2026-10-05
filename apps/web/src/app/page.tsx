import Link from 'next/link';

import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';

/**
 * Início.
 *
 * Enquanto o domínio não existe, esta página faz o que o `doctor` faz com as
 * checagens `PENDING`: mostra o que existe e aponta o diagnóstico, em vez de
 * fingir telas que ainda não têm o que mostrar.
 */
export default function HomePage() {
  return (
    <div className="space-y-6">
      <div className="space-y-2">
        <h1 className="text-2xl font-semibold tracking-tight">br-a-vera</h1>
        <p className="text-muted-foreground">
          Análise e diligência política com procedência: nenhum fato aparece aqui sem a fonte, o
          instante e o tipo de origem ao lado.
        </p>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="text-lg">Fundação</CardTitle>
          <CardDescription>
            A arquitetura está de pé — banco, coleta, diagnóstico. O domínio ainda não foi
            desenhado.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <Link href="/health" className="text-sm underline underline-offset-4">
            Ver o diagnóstico do ambiente
          </Link>
        </CardContent>
      </Card>
    </div>
  );
}
