import { describe, expect, it } from 'vitest';

import { redactSecrets, REDACTED_MAX_LENGTH } from './redact';

describe('redactSecrets', () => {
  it('redige Bearer token', () => {
    expect(redactSecrets('authorization: Bearer abc.def-ghi~jkl')).toBe(
      'authorization: Bearer [REDACTED]',
    );
  });

  it('redige JWT solto, sem o prefixo Bearer', () => {
    const jwt =
      'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiIxMjM0NTY3ODkwIiwibmFtZQ.SflKxwRJSMeKKF2QT4';

    expect(redactSecrets(`token=${jwt}`)).toBe('token=[JWT_REDACTED]');
  });

  it('redige e-mail', () => {
    expect(redactSecrets('user fabio.caffarello@gmail.com not found')).toBe(
      'user [EMAIL_REDACTED] not found',
    );
  });


  it('redige tudo que aparecer, não só a primeira ocorrência', () => {
    const redacted = redactSecrets('Bearer aaa e Bearer bbb');
    expect(redacted).toBe('Bearer [REDACTED] e Bearer [REDACTED]');
  });

  it('corta o texto: erro é diagnóstico, não dump de resposta', () => {
    expect(redactSecrets('x'.repeat(5_000))).toHaveLength(REDACTED_MAX_LENGTH);
  });

  it('preserva o que não é segredo', () => {
    expect(redactSecrets('HTTP 404 para /api/proposicoes?id=2270800')).toBe(
      'HTTP 404 para /api/proposicoes?id=2270800',
    );
  });

  it('undefined e vazio passam intactos', () => {
    expect(redactSecrets(undefined)).toBeUndefined();
    expect(redactSecrets('')).toBe('');
  });
});
