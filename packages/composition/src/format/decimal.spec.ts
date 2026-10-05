import { describe, expect, it } from 'vitest';

import {
  compareDecimal,
  formatPlain,
  formatPtBr,
  percentPlain,
  percentPtBr,
} from './decimal';

/**
 * As formatações que o terminal e a tela precisam fazer **igual**.
 *
 * ⚠️ **Este arquivo existe por causa de uma medição**, e o primeiro teste é ela:
 * no projeto de origem, `Number(x).toFixed(n)` produzia
 * `1.36` onde a convenção declarada do repositório (`ROUND_HALF_UP`, em
 * `decimal.ts`) dá `1.37`.
 */
describe('formatação decimal — a convenção do repositório, e não a do binário', () => {
  it('⚠️ **a meia unidade sobe, como `ROUND_HALF_UP` manda**', () => {
    /*
     * O caso real: `3,9 × 0,35 = 1,365`, e `(3.9*0.35).toFixed(2)` devolvia
     * `1.36` porque o valor binário mais próximo é `1,36499…`.
     */
    expect(formatPtBr('1.365', 2)).toBe('1,37');
    expect(formatPlain('1.365', 2)).toBe('1.37');
    expect(formatPtBr('16.955', 2)).toBe('16,96');
    expect(percentPtBr('0.125', 1)).toBe('12,5%');
    expect(percentPlain('0.1255', 1)).toBe('12.6%');
  });

  it('⚠️ **duas convenções, e cada borda usa a sua**', () => {
    /*
     * A web é texto em português, lido por gente; a saída do CLI é colada em
     * planilha e comparada em diff, e vírgula decimal ali quebra quem a consome.
     * Unificar seria errar num dos dois sentidos.
     */
    expect(formatPtBr('1234.56', 2)).toBe('1.234,56');
    expect(formatPlain('1234.56', 2)).toBe('1234.56');
  });

  it('agrupa milhar com ponto e separa decimal com vírgula', () => {
    expect(formatPtBr('12345.678', 2)).toBe('12.345,68');
    expect(formatPtBr('1234567.891', 2)).toBe('1.234.567,89');
    expect(formatPtBr('999', 0)).toBe('999');
    expect(formatPtBr('1000', 0)).toBe('1.000');
  });

  it('negativo mantém o sinal fora do agrupamento', () => {
    expect(formatPtBr('-1234.5', 2)).toBe('-1.234,50');
    expect(percentPtBr('-0.6119', 1)).toBe('-61,2%');
  });

  it('⚠️ **não depende de `toLocaleString`, e portanto nem de ICU**', () => {
    /*
     * `toLocaleString('pt-BR')` depende dos dados de ICU do runtime: o mesmo
     * número pode sair `1.234,56` numa máquina e `1,234.56` noutra. Num sistema
     * cuja saída é comparada entre execuções — golden, export versionado — isso é
     * não-determinismo que só aparece quando alguém roda noutro lugar.
     */
    expect(formatPtBr('1234.5', 2)).toBe('1.234,50');
    expect(formatPtBr('1234.5', 2)).toBe(formatPtBr('1234.50', 2));
  });

  it('a fração é a escala do domínio: `0,062` é 6,2%', () => {
    expect(percentPtBr('0.062')).toBe('6,2%');
    expect(percentPlain('0.062')).toBe('6.2%');
    expect(percentPtBr('1')).toBe('100,0%');
    expect(percentPtBr('0')).toBe('0,0%');
  });

  describe('a comparação', () => {
    it('ordena sem passar por `double`', () => {
      expect(compareDecimal('0.1', '0.2')).toBeLessThan(0);
      expect(compareDecimal('0.2', '0.1')).toBeGreaterThan(0);
      expect(compareDecimal('0.30', '0.3')).toBe(0);
    });

    it('⚠️ distingue valores que o `double` colapsaria', () => {
      /*
       * Dezoito dígitos significativos: em ponto flutuante os dois viram o mesmo
       * número e o comparador devolve zero, embaralhando a ordem de duas linhas
       * distintas. É o caso que a existência desta função defende.
       */
      const a = '0.100000000000000001';
      const b = '0.100000000000000002';

      expect(Number(a) - Number(b)).toBe(0);
      expect(compareDecimal(a, b)).toBeLessThan(0);
    });
  });
});
