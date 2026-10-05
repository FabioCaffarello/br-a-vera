import { PayloadContractError, SessionExpiredError } from '@br-a-vera/composition';
import { InsufficientEvidenceError } from '@br-a-vera/core/shared/domain/errors/insufficient-evidence.error';
import { EntityValidationError } from '@br-a-vera/core/shared/domain/validators/validation.error';
import { describe, expect, it } from 'vitest';

import { CliError, sessionExpired, toExitCode, validationFailed } from './errors';
import { EXIT_CODE } from './exit-codes';

/** O mapeamento de erro para código de saída é contrato público do CLI. */
describe('CliError', () => {
  it('usa ERROR como código padrão', () => {
    const error = new CliError('falhou');

    expect(error.exitCode).toBe(EXIT_CODE.ERROR);
    expect(error.details).toStrictEqual([]);
    expect(error.hint).toBeUndefined();
  });

  it('carrega código, detalhes e sugestão', () => {
    const error = new CliError('falhou', {
      exitCode: EXIT_CODE.INSUFFICIENT_EVIDENCE,
      details: ['faltou a declaração de bens de 2022'],
      hint: 'rode bravera collect',
    });

    expect(error.exitCode).toBe(EXIT_CODE.INSUFFICIENT_EVIDENCE);
    expect(error.details).toStrictEqual(['faltou a declaração de bens de 2022']);
    expect(error.hint).toBe('rode bravera collect');
  });
});

describe('sessionExpired', () => {
  it('mapeia para o código 2 e diz qual credencial renovar', () => {
    const error = sessionExpired(['fonte-token', 'fonte-chave']);

    expect(error.exitCode).toBe(EXIT_CODE.SESSION_EXPIRED);
    expect(error.message).toContain('fonte-chave, fonte-token');
    expect(error.hint).toContain('Renove a credencial');
  });
});

describe('toExitCode', () => {
  it('respeita o código do CliError', () => {
    expect(toExitCode(sessionExpired())).toBe(EXIT_CODE.SESSION_EXPIRED);
  });

  it('evidência insuficiente tem código próprio, não cai no ERROR genérico', () => {
    // A mesma decisão que `mapError` toma na web ao devolver 200: não saber é
    // resultado, não falha. Se as duas bordas divergirem, uma está mentindo.
    const error = new InsufficientEvidenceError({
      subject: 'evolução patrimonial do candidato',
      missing: ['declaração de bens de 2022'],
    });

    expect(toExitCode(error)).toBe(EXIT_CODE.INSUFFICIENT_EVIDENCE);
  });

  it('sessão expirada tem código próprio, não o genérico', () => {
    // Token vence e cookie morre: é estado esperado, e o código 2 diz ao script
    // que basta renovar a credencial.
    expect(toExitCode(new SessionExpiredError(['fonte-token']))).toBe(EXIT_CODE.SESSION_EXPIRED);
  });

  it('contrato de payload quebrado tem código próprio', () => {
    // Código 4: automação distingue "a fonte mudou de forma" de erro genérico
    // e sabe que a ação é olhar o snapshot CONTRACT_ERROR, não tentar de novo.
    expect(toExitCode(new PayloadContractError('teste.fonte-chave.registros', 'campo novo'))).toBe(
      EXIT_CODE.PAYLOAD_CONTRACT,
    );
  });

  it('trata erro desconhecido como ERROR', () => {
    expect(toExitCode(new Error('boom'))).toBe(EXIT_CODE.ERROR);
    expect(toExitCode('string solta')).toBe(EXIT_CODE.ERROR);
  });
});

describe('validationFailed', () => {
  it('achata os erros por campo em details legíveis', () => {
    // Sem isto o usuário veria `erro: Entity Validation Error` e nada mais: a
    // mensagem da classe é fixa, e o que importa está em `.error`, acumulado
    // pelo Notification Pattern (ADR-0005).
    const error = validationFailed(
      new EntityValidationError([
        { uf: ['source reports a different state for this mandate'] },
        { name: ['must not be empty when present', 'too short'] },
      ]),
    );

    expect(error).toBeInstanceOf(CliError);
    expect(error.exitCode).toBe(EXIT_CODE.ERROR);
    expect(error.details).toEqual([
      'uf: source reports a different state for this mandate',
      'name: must not be empty when present; too short',
    ]);
  });

  it('preserva erro sem campo, que o Notification guarda como string solta', () => {
    // `addError(msg)` sem campo é um erro da raiz do agregado — tipicamente um
    // `refine` sobre o objeto inteiro. Ele não tem `campo: mensagem` a montar.
    expect(validationFailed(new EntityValidationError(['regra do agregado'])).details).toEqual([
      'regra do agregado',
    ]);
  });
});
