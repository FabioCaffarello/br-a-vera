import { PayloadContractError, SessionExpiredError } from '@br-a-vera/composition';
import { InsufficientEvidenceError } from '@br-a-vera/core/shared/domain/errors/insufficient-evidence.error';
import type { BaseValidationError } from '@br-a-vera/core/shared/domain/validators/validation.error';

import { EXIT_CODE, type ExitCode } from './exit-codes';

/**
 * Erro que o CLI sabe traduzir em código de saída e mensagem.
 *
 * Comandos lançam `CliError`; `main` decide o código de saída. Nenhum comando
 * chama `process.exit` — isso mantém tudo testável e o fluxo de erro num lugar só.
 */
export class CliError extends Error {
  readonly exitCode: ExitCode;
  readonly details: readonly string[];
  /** O que o usuário deve fazer a seguir, quando há uma ação óbvia. */
  readonly hint: string | undefined;

  constructor(
    message: string,
    options: {
      exitCode?: ExitCode;
      details?: readonly string[];
      hint?: string;
    } = {},
  ) {
    super(message);
    this.name = 'CliError';
    this.exitCode = options.exitCode ?? EXIT_CODE.ERROR;
    this.details = options.details ?? [];
    this.hint = options.hint;
  }
}

/**
 * Traduz um agregado inválido em erro legível.
 *
 * Sem isto o usuário vê `erro: Entity Validation Error` e nada mais: a mensagem
 * de `EntityValidationError` é fixa, e o que ela diz de útil está em `.error`,
 * acumulado campo a campo pelo Notification Pattern (ADR-0005). A borda web tem
 * o equivalente — `mapError` devolve `fields` para o formulário renderizar.
 */
export function validationFailed(error: BaseValidationError): CliError {
  return new CliError(error.message, {
    details: error.error.flatMap((entry) =>
      typeof entry === 'string'
        ? [entry]
        : Object.entries(entry).map(([field, messages]) => `${field}: ${messages.join('; ')}`),
    ),
  });
}

export function sessionExpired(sites: readonly string[] = []): CliError {
  return new CliError(
    sites.length === 0
      ? 'Credencial da fonte expirada.'
      : `Credencial expirada para: ${[...sites].sort().join(', ')}.`,
    {
      exitCode: EXIT_CODE.SESSION_EXPIRED,
      hint: 'Renove a credencial da fonte e repita.',
    },
  );
}

/**
 * Traduz qualquer erro em código de saída.
 *
 * É a mesma decisão que `mapError` toma em `apps/web/src/lib/errors/`, com
 * outro vocabulário: lá o resultado é um código HTTP, aqui é um código de
 * saída. As duas precisam concordar sobre o que é falha e o que é estado
 * legítimo — evidência insuficiente é o segundo caso nas duas, e por isso tem
 * código próprio em vez de cair no `ERROR` genérico.
 */
export function toExitCode(error: unknown): ExitCode {
  if (error instanceof CliError) return error.exitCode;
  if (error instanceof InsufficientEvidenceError) return EXIT_CODE.INSUFFICIENT_EVIDENCE;
  if (error instanceof SessionExpiredError) return EXIT_CODE.SESSION_EXPIRED;
  if (error instanceof PayloadContractError) return EXIT_CODE.PAYLOAD_CONTRACT;
  return EXIT_CODE.ERROR;
}
