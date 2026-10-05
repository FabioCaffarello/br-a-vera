import type { PaginationOutput } from '@br-a-vera/core/shared/application/pagination-output';
import { describe, expect, it } from 'vitest';

import { toPaginatedView } from './pagination';
import { presentAll, type Presenter } from './presenter';

interface Uf {
  sigla: string;
  nome: string;
}

const upper: Presenter<Uf, string> = { present: (uf) => uf.sigla.toUpperCase() };

function page(props: Partial<PaginationOutput<Uf>> = {}): PaginationOutput<Uf> {
  return {
    items: [{ sigla: 'sp', nome: 'São Paulo' }],
    total: 1,
    current_page: 1,
    last_page: 1,
    per_page: 15,
    ...props,
  };
}

describe('presentAll', () => {
  it('aplica o presenter em ordem', () => {
    expect(
      presentAll(upper, [
        { sigla: 'sp', nome: 'São Paulo' },
        { sigla: 'rj', nome: 'Rio de Janeiro' },
      ]),
    ).toEqual(['SP', 'RJ']);
  });

  it('lista vazia devolve lista vazia', () => {
    expect(presentAll(upper, [])).toEqual([]);
  });
});

describe('toPaginatedView', () => {
  it('traduz o snake_case do FC3 e apresenta os itens', () => {
    const view = toPaginatedView(page({ total: 42, current_page: 2, last_page: 3 }), upper);

    expect(view).toEqual({
      items: ['SP'],
      total: 42,
      currentPage: 2,
      lastPage: 3,
      perPage: 15,
      hasPrevious: true,
      hasNext: true,
    });
  });

  it('primeira página não tem anterior', () => {
    expect(toPaginatedView(page({ current_page: 1, last_page: 3 }), upper).hasPrevious).toBe(false);
  });

  it('última página não tem próxima', () => {
    expect(toPaginatedView(page({ current_page: 3, last_page: 3 }), upper).hasNext).toBe(false);
  });

  it('resultado vazio não acende a próxima página', () => {
    // `last_page` é 0 com zero resultados, e a página corrente continua 1.
    const view = toPaginatedView(page({ items: [], total: 0, current_page: 1, last_page: 0 }), upper);

    expect(view.items).toEqual([]);
    expect(view.hasNext).toBe(false);
    expect(view.hasPrevious).toBe(false);
  });
});
