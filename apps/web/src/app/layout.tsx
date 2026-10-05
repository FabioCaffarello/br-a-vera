import type { Metadata } from 'next';
import Link from 'next/link';
import type { ReactNode } from 'react';

import './globals.css';

export const metadata: Metadata = {
  title: 'br-a-vera',
  description: 'Análise e diligência política: fatos com procedência, motores determinísticos.',
};

/**
 * Navegação do que já existe.
 *
 * Cresce junto com o roadmap. Link para rota que ainda não existe seria 404
 * disfarçado de funcionalidade: uma página entra aqui quando passa a existir.
 */
const NAV = [
  { href: '/', label: 'Início' },
  { href: '/health', label: 'Diagnóstico' },
] as const;

/**
 * Sem `next/font`: as fontes do Google seriam baixadas em tempo de build, e
 * este repositório precisa buildar offline. A pilha de sistema do Tailwind
 * resolve, e uma fonte própria entra por `next/font/local` quando houver.
 */
export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="pt-BR">
      <body className="min-h-screen antialiased">
        <header className="border-b">
          <div className="mx-auto flex max-w-4xl items-center gap-6 px-6 py-4">
            <Link href="/" className="font-mono text-sm font-semibold tracking-tight">
              br-a-vera
            </Link>
            <nav className="flex gap-4 text-sm text-muted-foreground">
              {NAV.map((item) => (
                <Link key={item.href} href={item.href} className="hover:text-foreground">
                  {item.label}
                </Link>
              ))}
            </nav>
          </div>
        </header>

        <main className="mx-auto max-w-4xl px-6 py-10">{children}</main>
      </body>
    </html>
  );
}
