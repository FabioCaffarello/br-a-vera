/**
 * Identidade do pacote, consumida pelo `bravera doctor` e pela página `/health`
 * para reportar o que está carregado.
 */
export const PACKAGE_INFO = {
  name: '@br-a-vera/core',
  role: 'Domínio, aplicação e infraestrutura. Sem dependência de framework.',
} as const;

export type PackageInfo = typeof PACKAGE_INFO;
