import type { Decimal } from '@br-a-vera/core/shared/domain/value-objects/decimal';
import { toDecimal } from '@br-a-vera/core/shared/domain/value-objects/decimal';

/**
 * Como um número decimal do domínio vira texto.
 *
 * Vive aqui pela mesma razão do `diagnostics/format.ts`: o CLI e a web mostram os
 * **mesmos números**, e a conversão de decimal para texto é decisão — quantas
 * casas, como arredondar —, não estilo.
 *
 * ### ⚠️ Por que `Decimal`, e não `Number`, mesmo sendo apresentação
 *
 * As versões anteriores destas funções usavam `Number(x)`, com a justificativa
 * escrita de que *"o número já foi decidido em decimal exato lá atrás, e nada
 * nesta camada volta a alimentar cálculo"*. No projeto de origem, uma medição
 * mostrou que a justificativa não se sustenta:
 *
 * ```
 * 3,9 × 0,35 = 1,365                             o exato
 * (3.9 * 0.35).toFixed(2)             → "1.36"   binário: o real é 1,36499…
 * Decimal(3.9).times(0.35).toFixed(2) → "1.37"   ROUND_HALF_UP, a convenção daqui
 * ```
 *
 * O erro é de um centavo e não muda decisão nenhuma. O que ele muda é a
 * **afirmação**: o [ADR-0006](../../../../docs/adr/0006-provenance-obrigatoria.md)
 * põe todo número sobre decimal — gasto público, doação, patrimônio declarado —,
 * e essa regra não tem asterisco para a camada de apresentação: a tela é
 * justamente onde quem confere o número olha.
 *
 * ### ⚠️ Duas convenções de saída, e a razão de não as unificar
 *
 * ```
 * pt-BR    1.234,56    a web — texto em português, lido por gente
 * plain    1234.56     o CLI — terminal, colado em planilha, comparado em diff
 * ```
 *
 * A tentação era uma convenção só. Ela está errada nos dois sentidos: o `--json`
 * e os exports em Markdown são **colados e comparados**, e vírgula
 * decimal ali quebra quem os consome; e uma tabela em português com `R$ 1.234,56`
 * ao lado de `-49.4%` lê como erro de dado.
 *
 * O que é defeito de verdade é a web usar as **duas**: no projeto de origem, um
 * presenter formatava dinheiro em pt-BR e o percentual ao lado saía com ponto,
 * na mesma linha da mesma tabela.
 *
 * ### ⚠️ E por que o agrupamento não passa por `toLocaleString`
 *
 * Ele depende dos dados de ICU disponíveis no runtime: o mesmo número pode sair
 * `1.234,56` numa máquina e `1,234.56` noutra, conforme como o Node foi
 * compilado. Num sistema cuja saída é comparada entre execuções — golden files,
 * Markdown versionado —, isso é não-determinismo que só aparece quando alguém
 * roda noutro lugar. Agrupar milhar é uma regex; a dependência de ambiente não
 * vale o que economiza.
 */

const THOUSANDS = /\B(?=(\d{3})+(?!\d))/g;

/**
 * Decimal com ponto e sem agrupamento: `1234.56`.
 *
 * **A saída do CLI**, e a única que pode ser colada num consumidor. É o que o
 * `--json` já devolve, e manter o texto humano na mesma forma evita que alguém
 * copie da tela um número que o parser recusa.
 */
export function formatPlain(value: string | Decimal, places: number): string {
  return toDecimal(value).toFixed(places);
}

/** Fração canônica → percentual, com ponto. A escala do domínio é sempre fração. */
export function percentPlain(fraction: string | Decimal, places = 1): string {
  return `${formatPlain(toDecimal(fraction).times(100), places)}%`;
}

/**
 * Decimal em português: `1.234,56`.
 *
 * **A saída da web.** Milhar com ponto, decimal com vírgula, arredondado com
 * `ROUND_HALF_UP` — a convenção declarada em `decimal.ts`.
 */
export function formatPtBr(value: string | Decimal, places: number): string {
  const fixed = formatPlain(value, places);
  const negative = fixed.startsWith('-');
  const [whole = '0', fraction] = (negative ? fixed.slice(1) : fixed).split('.');

  const grouped = whole.replace(THOUSANDS, '.');
  const sign = negative ? '-' : '';

  return fraction === undefined ? `${sign}${grouped}` : `${sign}${grouped},${fraction}`;
}

/**
 * Fração canônica → percentual em português.
 *
 * ⚠️ **É aqui que a web erra quando erra:** um percentual com ponto (`-49.4%`)
 * ao lado de um valor em pt-BR (`R$ 1.234,56`), na mesma tabela. Uma coluna com
 * duas convenções lê como erro de dado.
 */
export function percentPtBr(fraction: string | Decimal, places = 1): string {
  return `${formatPtBr(toDecimal(fraction).times(100), places)}%`;
}

/**
 * Compara dois decimais em texto, para ordenação.
 *
 * ⚠️ **Existe porque `Number(a) - Number(b)` num comparador é a mesma família de
 * defeito**, por outra porta: a diferença de dois `double` decide uma ordem que
 * tem significado — qual gasto aparece primeiro numa lista ordenada por valor. O
 * erro exigiria dois valores que concordam até o décimo quinto dígito, o que não
 * acontece na prática; mas a defesa custa uma linha, e *"na prática não
 * acontece"* é o que se diz antes de acontecer.
 */
export function compareDecimal(left: string | Decimal, right: string | Decimal): number {
  return toDecimal(left).comparedTo(toDecimal(right));
}
