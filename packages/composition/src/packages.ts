import { PACKAGE_INFO as collectors } from '@br-a-vera/collectors/package-info';
import { PACKAGE_INFO as core } from '@br-a-vera/core/package-info';

/**
 * Contrato estrutural do que o composition root espera de cada pacote.
 *
 * Vive aqui, e não em `core`, porque `collectors` não pode importar `core` —
 * a fronteira do ADR-0008 vale nos dois sentidos. O consumidor é quem declara
 * a forma que precisa.
 */
export interface PackageInfo {
  readonly name: string;
  readonly role: string;
}

/**
 * Pacotes que o composition root enxerga.
 *
 * Serve de diagnóstico (`bravera doctor`) e, principalmente, de prova de que
 * a resolução entre workspaces está funcionando: se um `exports` quebrar, isso
 * aqui deixa de compilar.
 */
export const WORKSPACE_PACKAGES: readonly PackageInfo[] = [core, collectors];
