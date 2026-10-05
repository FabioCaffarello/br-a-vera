/**
 * A árvore falsa da regra de ponto flutuante — **ela existe para violar**.
 *
 * Cada função abaixo é uma forma que a regra precisa pegar, ou uma que ela
 * precisa deixar passar. Quem a cruza é `tools/lint/verify-rules.mjs`, e o
 * arquivo está fora do `tsconfig` de qualquer workspace: ele nunca entra no
 * build nem no grafo do `arch:check`.
 *
 * ⚠️ **Não conserte nada aqui.** Um `Decimal` neste arquivo desliga a prova.
 */

/* --- as cinco formas que a regra PRECISA pegar ------------------------------ */

/** `Number(fracao) * 100` — a fração que vira percentual em ponto flutuante. */
export function fracaoParaPercentual(fraction: string): string {
  return `${(Number(fraction) * 100).toFixed(1)}%`;
}

/** `Number(x).toFixed(2)` — o arredondamento binário, na apresentação. */
export function dinheiro(amount: string): string {
  return Number(amount).toFixed(2);
}

/** `Number(a) - Number(b)` num comparador — a mesma família, por outra porta. */
export function ordenaPorValor(left: string, right: string): number {
  return Number(right) - Number(left);
}

/** `parseFloat` é o mesmo problema com outro nome. */
export function comParseFloat(raw: string): string {
  return parseFloat(raw).toFixed(2);
}

/** `toLocaleString` acrescenta dependência de ICU ao erro de arredondamento. */
export function comLocale(amount: string): string {
  return Number(amount).toLocaleString('pt-BR');
}

/* --- e as três que ela precisa DEIXAR passar -------------------------------- */

/** Contagem vinda do SQL: comparar não produz valor monetário. */
export function bancoVazio(total: unknown): boolean {
  return Number(total) === 0;
}

/** Inteiro de ambiente ou de linha de comando. */
export function timeout(raw: string | undefined): number {
  return Number(raw ?? 0);
}

/** `Number.isInteger` é membro, e não a conversão. */
export function ehInteiro(value: unknown): boolean {
  return Number.isInteger(value);
}
