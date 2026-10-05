/**
 * Códigos de saída do CLI.
 *
 * São contrato público: automação em torno do `bravera` decide o que fazer
 * a partir deles, sem parsear texto. Mudar um valor é breaking change.
 *
 * Ver docs/adr/0009-cli-deterministico.md.
 */
export const EXIT_CODE = {
  /** Tudo certo. */
  OK: 0,
  /** Falha genérica: erro de uso, exceção não prevista, checagem em FAIL. */
  ERROR: 1,
  /** Credencial de uma fonte expirada ou ausente — o usuário precisa renová-la. */
  SESSION_EXPIRED: 2,
  /** Dado insuficiente para concluir. Não é bug: é um resultado legítimo. */
  INSUFFICIENT_EVIDENCE: 3,
  /** A resposta de uma fonte externa não bate com o schema declarado pelo coletor. */
  PAYLOAD_CONTRACT: 4,
} as const;

export type ExitCode = (typeof EXIT_CODE)[keyof typeof EXIT_CODE];
