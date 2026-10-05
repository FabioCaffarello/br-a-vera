/**
 * Identidade do pacote, consumida pelo `bravera doctor` e pela página `/health`
 * para reportar o que está carregado.
 */
export const PACKAGE_INFO = {
  name: '@br-a-vera/collectors',
  role: 'Coleta de fontes externas. Não conhece domínio nem banco.',
} as const;

export type PackageInfo = typeof PACKAGE_INFO;
