import { NotFoundError } from '@br-a-vera/core/shared/domain/errors/not-found.error';
import type { FieldsErrors } from '@br-a-vera/core/shared/domain/validators/validator-fields-interface';
import { notFound, unstable_rethrow } from 'next/navigation';

import { mapError, type ErrorKind } from './map-error';

/**
 * Invólucros de borda em volta de `mapError`.
 *
 * Cada um traduz o mesmo mapeamento para o que a sua borda sabe devolver:
 * Server Action devolve um resultado tipado, Route Handler devolve `Response`,
 * página chama `notFound()`. A decisão sobre o que cada erro significa está em
 * `map-error.ts` e em nenhum destes.
 */

/**
 * Resultado de uma Server Action.
 *
 * `INSUFFICIENT_EVIDENCE` é um braço próprio, e não um erro: o tipo obriga
 * quem consome a tratar "o sistema não sabe" como caso legítimo, em vez de
 * deixar isso cair num `catch` genérico. É a regra de domínio virando tipo.
 */
export type ActionResult<T> =
  | { readonly status: 'OK'; readonly data: T }
  | {
      readonly status: 'INSUFFICIENT_EVIDENCE';
      readonly message: string;
      readonly missing: readonly string[];
      readonly blocks: readonly string[];
    }
  | {
      readonly status: 'ERROR';
      readonly kind: ErrorKind;
      readonly httpStatus: number;
      readonly message: string;
      readonly fields: readonly FieldsErrors[];
    };

/**
 * Envolve uma Server Action.
 *
 * `unstable_rethrow` vem antes de tudo no `catch`: `redirect()` e `notFound()`
 * sinalizam por exceção no App Router, e engoli-las aqui transformaria um
 * redirect em erro 500 — um bug que só aparece em runtime, na tela errada.
 */
export function withErrorMapping<Args extends readonly unknown[], T>(
  action: (...args: Args) => Promise<T>,
): (...args: Args) => Promise<ActionResult<T>> {
  return async (...args: Args): Promise<ActionResult<T>> => {
    try {
      return { status: 'OK', data: await action(...args) };
    } catch (error) {
      unstable_rethrow(error);

      const mapped = mapError(error);

      if (mapped.kind === 'INSUFFICIENT_EVIDENCE') {
        return {
          status: 'INSUFFICIENT_EVIDENCE',
          message: mapped.message,
          missing: mapped.missing,
          blocks: mapped.blocks,
        };
      }

      return {
        status: 'ERROR',
        kind: mapped.kind,
        httpStatus: mapped.httpStatus,
        message: mapped.message,
        fields: mapped.fields,
      };
    }
  };
}

/**
 * Envolve um Route Handler.
 *
 * O corpo de erro é o `MappedError` sem envelope, pelo mesmo motivo de
 * `GET /api/health`: quem consome com `curl | jq` recebe a estrutura direto.
 */
export function withRouteErrorMapping<Args extends readonly unknown[]>(
  handler: (...args: Args) => Promise<Response>,
): (...args: Args) => Promise<Response> {
  return async (...args: Args): Promise<Response> => {
    try {
      return await handler(...args);
    } catch (error) {
      unstable_rethrow(error);

      const mapped = mapError(error);
      return Response.json(mapped, { status: mapped.httpStatus });
    }
  };
}

/**
 * Borda de renderização: `NotFoundError` vira a página 404 do Next.
 *
 * Só para Server Components. Numa Server Action, `notFound()` trocaria a tela
 * inteira e levaria junto o estado do formulário — lá o certo é devolver o
 * `ActionResult` e deixar a UI decidir.
 */
export async function orNotFound<T>(work: () => Promise<T>): Promise<T> {
  try {
    return await work();
  } catch (error) {
    if (error instanceof NotFoundError) notFound();
    throw error;
  }
}
