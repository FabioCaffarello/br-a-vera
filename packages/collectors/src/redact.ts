/**
 * Redação de segredo em texto que vai para log, erro ou snapshot.
 *
 * A camada de coleta é a única que enxerga token, cookie de sessão e e-mail — e
 * é dela que sai o `responseBody` que vira mensagem de erro e corpo de snapshot
 * com `CONTRACT_ERROR`. Um `Bearer` vazando para o banco fica lá.
 *
 * Redação é irreversível de propósito: o objetivo é que o segredo não exista no
 * artefato, não que seja recuperável por quem tiver a chave.
 */

const PATTERNS: readonly (readonly [RegExp, string])[] = [
  [/Bearer\s+[A-Za-z0-9._~-]+/gi, 'Bearer [REDACTED]'],
  // JWT: três blocos base64url separados por ponto.
  [/[A-Za-z0-9_-]{20,}\.[A-Za-z0-9_-]{20,}\.[A-Za-z0-9_-]{10,}/g, '[JWT_REDACTED]'],
  [/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi, '[EMAIL_REDACTED]'],
];

/** Trecho guardado de um corpo de resposta. Erro é diagnóstico, não dump. */
export const REDACTED_MAX_LENGTH = 1_000;

export function redactSecrets(value: string): string;
export function redactSecrets(value: string | undefined): string | undefined;
export function redactSecrets(value: string | undefined): string | undefined {
  if (value === undefined || value.length === 0) return value;

  let redacted = value;
  for (const [pattern, replacement] of PATTERNS) {
    redacted = redacted.replace(pattern, replacement);
  }

  return redacted.slice(0, REDACTED_MAX_LENGTH);
}
