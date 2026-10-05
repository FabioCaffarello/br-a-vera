import { getTableName, is, Table } from 'drizzle-orm';
import { describe, expect, it } from 'vitest';

import * as barrel from './schema';
import { schema } from './schema';

/**
 * O barrel de schemas mora em duas listas, e este teste as amarra.
 *
 * O comentário do `schema.ts` explica por que **as duas** existem: o objeto
 * `schema` é o que vai para `drizzle(client, { schema })`, e a reexportação
 * nominal é o que o drizzle-kit varre para descobrir tabela. Uma tabela que só
 * está no objeto é invisível para o gerador — ele reporta *"No schema changes"*
 * e a migration não sai; uma que só está na reexportação é invisível para o
 * drizzle em tempo de execução.
 *
 * **As duas listas já divergiram no projeto de origem**, e em silêncio: nada
 * usava `db.query.*` e as migrations eram escritas à mão, então as omissões
 * esperaram a primeira consulta que não fosse.
 *
 * A checagem é sobre os **exports do módulo**, e não sobre uma lista escrita
 * aqui: uma lista aqui seria a terceira cópia, e ela também poderia ficar para
 * trás.
 */

/** Toda tabela drizzle exportada nominalmente por `schema.ts`. */
const namedTables = Object.entries(barrel)
  .filter(([, value]) => is(value, Table))
  .map(([exportName, value]) => ({ exportName, tableName: getTableName(value as Table) }));

/** Toda tabela drizzle que chegou ao objeto `schema`. */
const objectTables = Object.entries(schema)
  .filter(([, value]) => is(value, Table))
  .map(([key, value]) => ({ key, tableName: getTableName(value as Table) }));

describe('o barrel de schemas', () => {
  it('tem pelo menos uma tabela — senão as duas comparações abaixo passam vazias', () => {
    expect(objectTables.length).toBeGreaterThan(0);
  });

  it('toda tabela do objeto `schema` também é export nominal', () => {
    /*
     * A direção que o drizzle-kit lê. Uma tabela que falha aqui existe no banco
     * e não existe para o gerador de migrations — e a próxima `db:generate`
     * propõe criá-la de novo.
     */
    const named = new Set(namedTables.map((table) => table.tableName));
    const missing = objectTables
      .map((table) => table.tableName)
      .filter((tableName) => !named.has(tableName))
      .sort();

    expect(missing).toEqual([]);
  });

  it('toda tabela reexportada nominalmente também está no objeto `schema`', () => {
    /*
     * A direção que o drizzle lê em tempo de execução. Uma tabela que falha aqui
     * não aparece em `db.query.*` nem no tipo `Schema`.
     */
    const inObject = new Set(objectTables.map((table) => table.tableName));
    const missing = namedTables
      .map((table) => table.tableName)
      .filter((tableName) => !inObject.has(tableName))
      .sort();

    expect(missing).toEqual([]);
  });

  it('nenhuma tabela aparece duas vezes no objeto sob chaves diferentes', () => {
    /*
     * Dois spreads que declarassem a mesma tabela produziriam duas chaves para
     * uma linha só, e o `db.query` responderia por uma delas em silêncio.
     */
    const byTableName = new Map<string, string[]>();

    for (const { key, tableName } of objectTables) {
      byTableName.set(tableName, [...(byTableName.get(tableName) ?? []), key]);
    }

    const duplicated = [...byTableName.entries()]
      .filter(([, keys]) => keys.length > 1)
      .map(([tableName, keys]) => `${tableName}: ${keys.join(', ')}`);

    expect(duplicated).toEqual([]);
  });
});
