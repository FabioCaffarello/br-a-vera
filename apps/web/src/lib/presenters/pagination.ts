import type { PaginationOutput } from '@br-a-vera/core/shared/application/pagination-output';

import { presentAll, type Presenter } from './presenter';

/**
 * Paginação como a tela usa.
 *
 * O `PaginationOutput` do FC3 vem em `snake_case` e sem os derivados; toda
 * tabela recalcularia `hasNext` do mesmo jeito, e uma delas erraria a
 * comparação. Aqui é uma vez só.
 */
export interface PaginatedView<View> {
  readonly items: readonly View[];
  readonly total: number;
  readonly currentPage: number;
  readonly lastPage: number;
  readonly perPage: number;
  readonly hasPrevious: boolean;
  readonly hasNext: boolean;
}

export function toPaginatedView<Model, View>(
  output: PaginationOutput<Model>,
  presenter: Presenter<Model, View>,
): PaginatedView<View> {
  return {
    items: presentAll(presenter, output.items),
    total: output.total,
    currentPage: output.current_page,
    lastPage: output.last_page,
    perPage: output.per_page,
    hasPrevious: output.current_page > 1,
    // `<` e não `!==`: com resultado vazio o `last_page` é 0 e a página
    // corrente é 1, e `!==` acenderia um "próxima" que não existe.
    hasNext: output.current_page < output.last_page,
  };
}
