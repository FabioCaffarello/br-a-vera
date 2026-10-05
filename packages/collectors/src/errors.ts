/**
 * Erros da camada de coleta.
 *
 * Ficam aqui, e não em `packages/core`, porque este pacote é folha: não importa
 * o domínio nem é importado por ele. Quem traduz um erro de coleta para a borda
 * — código de saída no CLI, HTTP na web — é o composition root.
 */
export class CollectorError extends Error {
  constructor(message: string) {
    super(message);
    this.name = new.target.name;
  }
}

/**
 * Duas definições disputando o mesmo id.
 *
 * Falha no registro, e não na primeira coleta: um id duplicado significa que
 * dois coletores diferentes gravariam snapshots sob a mesma procedência, e
 * descobrir isso depois é descobrir com o dado já no banco.
 */
export class DuplicateCollectorError extends CollectorError {
  constructor(readonly id: string) {
    super(`Já existe um coletor registrado com o id "${id}".`);
  }
}

export class CollectorNotFoundError extends CollectorError {
  constructor(
    readonly id: string,
    known: readonly string[],
  ) {
    super(
      `Nenhum coletor registrado com o id "${id}". ` +
        `Registrados: ${known.length === 0 ? 'nenhum' : known.join(', ')}.`,
    );
  }
}

/** Definição que não satisfaz as invariantes do registry. */
export class InvalidCollectorError extends CollectorError {
  constructor(
    readonly id: string,
    readonly reason: string,
  ) {
    super(`Coletor "${id}" inválido: ${reason}`);
  }
}

/**
 * Um coletor tentou usar um método que não é `GET` sem estar autorizado.
 *
 * A coleta é somente leitura: esta plataforma consulta fontes, não escreve
 * nelas. Não é defesa contra ataque, é defesa contra distração — o dia em que
 * alguém copiar um coletor e trocar o método sem perceber o que isso significa
 * para o sistema de outra pessoa.
 */
export class WriteMethodBlockedError extends CollectorError {
  constructor(
    readonly collectorId: string,
    readonly method: string,
  ) {
    super(
      `Coletor "${collectorId}" tentou ${method}, e não está em SAFE_POST_COLLECTORS. ` +
        'A coleta é somente leitura: acrescentar um coletor à lista exige ' +
        'justificativa explícita no PR, com a verificação de que o endpoint não muta.',
    );
  }
}

/** Configuração de site inválida — URL malformada, timeout não numérico. */
export class SiteConfigError extends CollectorError {}

/**
 * A resposta da fonte não bate com o schema que o coletor declara.
 *
 * É o erro mais importante da coleta, e o motivo de o `payload` ser validado com
 * `.strict()`: sem ele, um campo renomeado pela fonte vira `undefined`, que vira
 * `NaN`, que vira um número errado num dossiê — e ninguém descobre. Falhar alto
 * é a única alternativa aceitável.
 *
 * O snapshot **é gravado assim mesmo**, com status `CONTRACT_ERROR`: o corpo
 * cru é a prova do que mudou, e descartá-lo deixaria o sistema sabendo que algo
 * quebrou sem o material para descobrir o quê.
 *
 * Na web responde **200** com aviso de drift da fonte — a aplicação continua de
 * pé; no CLI, código de saída 4.
 */
export class PayloadContractError extends CollectorError {
  constructor(
    readonly collectorId: string,
    /** O que o schema recusou, já redigido. */
    readonly reason: string,
    /** O snapshot `CONTRACT_ERROR` gravado, quando houve sink. */
    readonly snapshotId?: string,
  ) {
    super(`O payload de ${collectorId} não bate com o contrato declarado: ${reason}`);
  }
}

/** Entrada que não satisfaz o schema declarado pelo coletor. */
export class CollectorInputError extends CollectorError {
  constructor(
    readonly collectorId: string,
    readonly reason: string,
  ) {
    super(`Entrada inválida para ${collectorId}: ${reason}`);
  }
}

/**
 * A credencial de uma fonte expirou, ou nunca existiu.
 *
 * É estado esperado, não defeito: token vence, chave é revogada, cookie de
 * sessão morre. Por isso tem classe própria e tradução própria em cada borda —
 * 401 na web, código de saída 2 no CLI. Cair no erro genérico faria o usuário
 * procurar bug onde só falta renovar a credencial.
 */
export class SessionExpiredError extends CollectorError {
  /** Sites cuja credencial falta ou venceu. */
  readonly sites: readonly string[];

  constructor(sites: readonly string[]) {
    super(
      sites.length === 0
        ? 'Credencial da fonte expirada.'
        : `Credencial expirada para: ${[...sites].sort().join(', ')}.`,
    );

    this.sites = [...sites];
  }
}

/**
 * A chamada HTTP falhou: status fora de 2xx, timeout, JSON inválido, rede.
 *
 * `responseBody` já vem redigido (`redactSecrets`): esta mensagem acaba em log
 * e no snapshot `CONTRACT_ERROR`. Um token que vaza para o banco fica no banco.
 */
export class SourceHttpError extends CollectorError {
  readonly status: number | undefined;
  readonly url: string | undefined;
  readonly responseBody: string | undefined;

  constructor(
    message: string,
    options: {
      status?: number;
      url?: string;
      responseBody?: string;
      cause?: unknown;
    } = {},
  ) {
    super(message);
    this.cause = options.cause;
    this.status = options.status;
    this.url = options.url;
    this.responseBody = options.responseBody;
  }
}
