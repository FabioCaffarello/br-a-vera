import { PayloadContractError, SessionExpiredError } from '@br-a-vera/composition';
import { InsufficientEvidenceError } from '@br-a-vera/core/shared/domain/errors/insufficient-evidence.error';
import { InvalidArgumentError } from '@br-a-vera/core/shared/domain/errors/invalid-argument.error';
import { NotFoundError } from '@br-a-vera/core/shared/domain/errors/not-found.error';
import { BaseValidationError } from '@br-a-vera/core/shared/domain/validators/validation.error';
import type { FieldsErrors } from '@br-a-vera/core/shared/domain/validators/validator-fields-interface';

/**
 * Tradução de erro de domínio para a borda HTTP.
 *
 * Porte dos filters do FC3 (`not-found-error.filter.ts`,
 * `entity-validation-error.filter.ts`) para o App Router.
 *
 * Esta função é pura de propósito: ela é a única que decide o que cada erro
 * significa, e Server Action, Route Handler e página são só invólucros em volta
 * dela. Um mapeamento por borda seria três respostas diferentes para o mesmo
 * erro — o mesmo problema que o diagnóstico compartilhado resolve para o
 * `doctor` e a `/health`.
 */

export type ErrorKind =
  | 'NOT_FOUND'
  | 'VALIDATION'
  | 'INVALID_ARGUMENT'
  | 'INSUFFICIENT_EVIDENCE'
  | 'SESSION_EXPIRED'
  | 'SOURCE_DRIFT'
  | 'UNEXPECTED';

export interface MappedError {
  readonly kind: ErrorKind;
  readonly httpStatus: number;
  readonly message: string;
  /** Erros por campo, para o formulário. Vazio quando o erro não os traz. */
  readonly fields: readonly FieldsErrors[];
  /** Fatos que faltam. Só em `INSUFFICIENT_EVIDENCE`. */
  readonly missing: readonly string[];
  /** O que fica bloqueado enquanto faltarem. Só em `INSUFFICIENT_EVIDENCE`. */
  readonly blocks: readonly string[];
  /** O snapshot `CONTRACT_ERROR`. Só em `SOURCE_DRIFT`, e é o link do banner. */
  readonly snapshotId: string | undefined;
}

const EMPTY = { fields: [], missing: [], blocks: [], snapshotId: undefined } as const;

export function mapError(error: unknown): MappedError {
  if (error instanceof NotFoundError) {
    return { ...EMPTY, kind: 'NOT_FOUND', httpStatus: 404, message: error.message };
  }

  /*
   * `InsufficientEvidenceError` responde **200**.
   *
   * Não é engano na tabela: o sistema tem o direito de não saber, e esconder
   * isso atrás de um 4xx transformaria um resultado legítimo em defeito
   * aparente. A borda devolve o que falta e o que aquilo bloqueia; quem
   * renderiza mostra a tela de evidência insuficiente, não um erro.
   */
  if (error instanceof InsufficientEvidenceError) {
    return {
      ...EMPTY,
      kind: 'INSUFFICIENT_EVIDENCE',
      httpStatus: 200,
      message: error.message,
      missing: error.missing,
      blocks: error.blocks,
    };
  }

  // Cobre EntityValidationError, SearchValidationError e LoadEntityError — os
  // três carregam erros por campo, e o formulário trata os três igual.
  if (error instanceof BaseValidationError) {
    return {
      ...EMPTY,
      kind: 'VALIDATION',
      httpStatus: 422,
      message: error.message,
      fields: error.error,
    };
  }

  if (error instanceof InvalidArgumentError) {
    return { ...EMPTY, kind: 'INVALID_ARGUMENT', httpStatus: 400, message: error.message };
  }

  /*
   * Credencial de fonte expirada responde **401**, com classe própria.
   *
   * Não é defeito: token vence e cookie morre. Cair no 500 genérico faria o
   * usuário procurar bug onde só falta renovar a credencial.
   */
  if (error instanceof SessionExpiredError) {
    return { ...EMPTY, kind: 'SESSION_EXPIRED', httpStatus: 401, message: error.message };
  }

  /*
   * Drift da fonte responde **200**, como evidência insuficiente.
   *
   * A fonte mudou a forma de uma resposta; o sistema não tem o dado, mas também
   * não está quebrado. A tela mostra aviso de drift com link para o snapshot
   * `CONTRACT_ERROR` — que é a prova do que mudou.
   */
  if (error instanceof PayloadContractError) {
    return {
      ...EMPTY,
      kind: 'SOURCE_DRIFT',
      httpStatus: 200,
      message: error.message,
      snapshotId: error.snapshotId,
    };
  }

  /*
   * Erros ainda sem tradução própria caem aqui como 500.
   *
   * A mensagem original é preservada: este é um sistema privado de uso próprio,
   * e um 500 mudo custa mais em depuração do que ganha em discrição.
   */
  return {
    ...EMPTY,
    kind: 'UNEXPECTED',
    httpStatus: 500,
    message: error instanceof Error ? error.message : String(error),
  };
}
