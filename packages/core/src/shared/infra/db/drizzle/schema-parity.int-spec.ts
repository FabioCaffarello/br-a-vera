import { getTableName, is, Table } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { createTestDatabase } from '../../testing/database';

import { schema } from './schema';

/**
 * O banco migrado × o barrel de schemas: as mesmas tabelas, dos dois lados.
 *
 * ### ⚠️ O buraco que faltava entre as duas guardas que já existiam
 *
 * `schema-barrel.spec.ts` amarra as **duas listas de código** — o objeto `schema`
 * e a reexportação nominal — e nunca abre um banco. Uma guarda de `CHECK` abre
 * um banco migrado e confere as restrições, e não olha para tabela nenhuma. Uma
 * tabela declarada num `*.schema.ts` e **esquecida na migration** passa pelas duas:
 * o typecheck aprova, o `arch:check` aprova, o `verify` fica verde, e o defeito
 * aparece no primeiro `INSERT` como `no such table`.
 *
 * Não é hipótese. No projeto de origem, um achado da mesma família: o `doctor`
 * dizia `✓ Banco de dados` com o banco quatro migrations atrás do código, e a
 * primeira escrita real teria dado `no such table` logo depois de o diagnóstico
 * aprovar o ambiente. Ali faltava aplicar as migrations; aqui faltaria
 * escrevê-las.
 *
 * ### A comparação é nos dois sentidos, e cada um pega uma coisa diferente
 *
 * ```
 * no código e não no banco   migration esquecida  → `no such table` em produção
 * no banco e não no código   tabela órfã          → ninguém a lê, e ela não some
 * ```
 *
 * A segunda direção é mais frouxa por natureza — uma tabela pode existir só para
 * o migrator — e por isso as exceções abaixo são nomeadas uma a uma, com razão.
 * Uma exceção sem razão escrita é uma lista que cresce até não guardar mais nada,
 * que é como, no projeto de origem, um `options.exclude.path` do
 * dependency-cruiser desligou em silêncio quatro regras inteiras do gate.
 */

/**
 * Tabelas que existem no banco e **não** têm schema drizzle, por desenho.
 *
 * `__drizzle_migrations` é do migrator: ele a cria e a lê para saber o que já
 * aplicou. Declará-la no barrel a poria no `drizzle(client, { schema })` e
 * convidaria código de aplicação a consultá-la — o `schema-state.ts` já a lê por
 * SQL cru, que é o nível certo de acesso para um detalhe do migrator.
 *
 * `sqlite_sequence` é da própria engine, e só aparece quando existe `AUTOINCREMENT`.
 */
const NOT_APPLICATION_TABLES: readonly string[] = ['__drizzle_migrations', 'sqlite_sequence'];

let tablesInDatabase: readonly string[];
let dispose: () => Promise<void>;

beforeAll(async () => {
  const database = await createTestDatabase();
  dispose = database.dispose;

  const rows = await database.db.all<{ name: string }>(
    `SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%'`,
  );

  tablesInDatabase = rows
    .map((row) => row.name)
    .filter((name) => !NOT_APPLICATION_TABLES.includes(name))
    .sort();
});

afterAll(async () => {
  await dispose();
});

/** Toda tabela que o código declara, pelo nome que ela tem no banco. */
const tablesInCode = Object.values(schema)
  .filter((value) => is(value, Table))
  .map((value) => getTableName(value as Table))
  .sort();

describe('o banco migrado × o barrel de schemas', () => {
  it('tem tabelas dos dois lados — senão as comparações abaixo passam vazias', () => {
    expect(tablesInCode.length).toBeGreaterThan(0);
    expect(tablesInDatabase.length).toBeGreaterThan(0);
  });

  it('⚠️ toda tabela declarada em código existe no banco migrado', () => {
    /*
     * A direção que dói. Uma tabela que falha aqui foi declarada num
     * `*.schema.ts`, passou pelo typecheck, entrou no container — e a migration
     * que a cria nunca foi escrita. O repositório dela levanta `no such table` na
     * primeira escrita real, depois de o `verify` inteiro ter ficado verde.
     */
    const missing = tablesInCode.filter((table) => !tablesInDatabase.includes(table));

    expect(missing).toEqual([]);
  });

  it('nenhuma tabela do banco ficou sem schema declarado', () => {
    /*
     * A direção frouxa: uma tabela criada por migration e sem schema no código é
     * uma tabela que ninguém lê pelo drizzle. Pode ser legítima — as duas
     * exceções acima são —, mas precisa ser **nomeada**, e não descoberta seis
     * meses depois por alguém tentando entender por que ela existe.
     */
    const orphaned = tablesInDatabase.filter((table) => !tablesInCode.includes(table));

    expect(orphaned).toEqual([]);
  });

  it('nenhuma migration criou duas tabelas com o mesmo nome do lado do código', () => {
    /* Dois schemas para uma tabela só: o `db.query` responderia por um deles. */
    const seen = new Set<string>();
    const duplicated = tablesInCode.filter((table) => !seen.add(table));

    expect(duplicated).toEqual([]);
  });
});
