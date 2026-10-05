import { describe, expect, it } from 'vitest';

import { canonicalJson, requestHash } from './request-hash';

describe('canonicalJson', () => {
  it('ordena as chaves', () => {
    // Sem isso, a mesma coleta escrita em outra ordem daria hash diferente e
    // duplicaria snapshot.
    expect(canonicalJson({ b: 2, a: 1 })).toBe(canonicalJson({ a: 1, b: 2 }));
  });

  it('preserva a ordem de array', () => {
    // Ordem de array é significativa: `[a, b]` não é `[b, a]`.
    expect(canonicalJson(['a', 'b'])).not.toBe(canonicalJson(['b', 'a']));
  });

  it('ordena chaves aninhadas também', () => {
    expect(canonicalJson({ x: { b: 2, a: 1 } })).toBe(canonicalJson({ x: { a: 1, b: 2 } }));
  });

  it('omite undefined: chave ausente e chave undefined são a mesma pergunta', () => {
    expect(canonicalJson({ a: 1, b: undefined })).toBe(canonicalJson({ a: 1 }));
  });

  it.each([
    [null, 'null'],
    [undefined, 'null'],
    [1, '1'],
    ['x', '"x"'],
    [true, 'true'],
  ])('serializa %s', (value, expected) => {
    expect(canonicalJson(value)).toBe(expected);
  });
});

describe('requestHash', () => {
  const base = { collectorId: 'teste.fonte-chave.registros', collectorVersion: 1, input: { subject: '204554' } };

  it('é estável para a mesma pergunta', () => {
    expect(requestHash(base)).toBe(requestHash(base));
  });

  it('não depende da ordem em que a entrada foi montada', () => {
    expect(requestHash({ ...base, input: { subject: '204554', period: '5y' } })).toBe(
      requestHash({ ...base, input: { period: '5y', subject: '204554' } }),
    );
  });

  it('muda com a entrada', () => {
    expect(requestHash({ ...base, input: { subject: '160976' } })).not.toBe(requestHash(base));
  });

  it('muda com a versão do coletor', () => {
    // Subir a versão invalida o cache do coletor inteiro, que é o que se quer
    // quando o contrato muda: snapshot antigo não responde a pergunta nova.
    expect(requestHash({ ...base, collectorVersion: 2 })).not.toBe(requestHash(base));
  });

  it('muda com o coletor', () => {
    expect(requestHash({ ...base, collectorId: 'teste.fonte-chave.votacoes' })).not.toBe(
      requestHash(base),
    );
  });

  it('é um sha256 em hexadecimal', () => {
    expect(requestHash(base)).toMatch(/^[0-9a-f]{64}$/);
  });
});
