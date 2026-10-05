import { AsyncLocalStorage } from 'node:async_hooks';

import { drizzle } from 'drizzle-orm/libsql';

import type { AggregateRoot } from '../../../domain/aggregate-root';
import { InvalidArgumentError } from '../../../domain/errors/invalid-argument.error';
import type { IUnitOfWork } from '../../../domain/repository/unit-of-work.interface';
import type { Client, Database, Db, Transaction } from './client';
import { schema } from './schema';

/**
 * Unidade de trabalho sobre libsql.
 *
 * O `IUnitOfWork` do FC3 é imperativo (`start` / `commit` / `rollback`), e o
 * libsql expõe transação interativa com exatamente essa forma — o drizzle
 * aceita a transação como client, então as consultas rodam dentro dela. Foi o
 * que permitiu portar o `ApplicationService` sem alterar sua semântica.
 *
 * A transação é aberta em modo `write`, que toma o lock de escrita de imediato.
 * Com um único escritor no SQLite, falhar cedo por contenção é melhor que
 * descobrir no meio da transação.
 *
 * **Regra que acompanha esta classe:** nenhuma chamada de coletor ou de LLM
 * roda dentro de `do()`. O lock de escrita não pode ficar preso esperando rede.
 *
 * **Aninhamento não é concorrência.** A instância é singleton no container, o
 * que repete a escolha do FC3. Só que "existe transação aberta" é ambíguo:
 * pode ser trabalho aninhado — que deve reusar — ou outra operação em paralelo
 * — que não deve. O `AsyncLocalStorage` desfaz a ambiguidade: reusa apenas
 * dentro do mesmo contexto assíncrono; uma operação concorrente encontra a
 * transação ocupada e falha alto, em vez de entrar nela em silêncio.
 */
export class UnitOfWorkLibsql implements IUnitOfWork {
  private transaction: Transaction | null = null;
  private transactionDb: Db | null = null;
  private aggregateRoots = new Set<AggregateRoot>();
  private readonly scope = new AsyncLocalStorage<true>();
  private starting = false;

  constructor(private readonly database: Database) {}

  async start(): Promise<void> {
    // `starting` fecha a janela entre pedir a transação e recebê-la: sem ele,
    // uma segunda operação passa pela guarda enquanto a primeira ainda aguarda
    // o `client.transaction()`, e o erro vira uma mensagem do libsql em vez de
    // um erro de domínio.
    if (this.transaction || this.starting) {
      throw new InvalidArgumentError(
        'Unit of work already started. Use do() for nested work.',
      );
    }

    this.starting = true;
    try {
      await this.open();
    } finally {
      this.starting = false;
    }
  }

  private async open(): Promise<void> {
    this.transaction = await this.database.client.transaction('write');
    // O drizzle aceita a transação interativa como client em runtime, mas a
    // assinatura só declara `string | Client`. O comportamento está coberto
    // pelos testes de integração desta classe.
    this.transactionDb = drizzle(this.transaction as unknown as Client, { schema });
  }

  async commit(): Promise<void> {
    if (!this.transaction) {
      throw new InvalidArgumentError('Cannot commit: no transaction in progress');
    }

    const transaction = this.transaction;
    this.reset();
    await transaction.commit();
  }

  /**
   * Tolerante de propósito: `ApplicationService.fail()` pode ser chamado depois
   * de um commit que já fechou a transação — abortar ali esconderia o erro
   * original que causou o rollback.
   */
  async rollback(): Promise<void> {
    if (!this.transaction) return;

    const transaction = this.transaction;
    this.reset();
    await transaction.rollback();
  }

  async do<T>(workFn: (uow: IUnitOfWork) => Promise<T>): Promise<T> {
    // Trabalho aninhado no mesmo contexto reusa a transação: o commit é de
    // quem abriu. Fora do contexto, `start()` recusa — é outra operação.
    if (this.scope.getStore()) {
      return workFn(this);
    }

    await this.start();

    return this.scope.run(true, async () => {
      try {
        const result = await workFn(this);
        await this.commit();
        return result;
      } catch (error) {
        await this.rollback();
        throw error;
      }
    });
  }

  /** Dentro de transação devolve a conexão transacional; fora, a normal. */
  getTransaction(): Db {
    return this.transactionDb ?? this.database.db;
  }

  hasOpenTransaction(): boolean {
    return this.transaction !== null;
  }

  addAggregateRoot(aggregateRoot: AggregateRoot): void {
    this.aggregateRoots.add(aggregateRoot);
  }

  getAggregateRoots(): AggregateRoot[] {
    return [...this.aggregateRoots];
  }

  /** Fecha uma transação esquecida em aberto. Chamado no encerramento do processo. */
  async dispose(): Promise<void> {
    await this.rollback();
  }

  private reset(): void {
    this.transaction = null;
    this.transactionDb = null;
    this.aggregateRoots.clear();
  }
}
