import type { ZodType } from 'zod';

import type { QueryParams } from './query';
import type { AuthRequirement, SiteId } from './sites';

/**
 * A unidade de coleta.
 *
 * Um coletor sabe falar HTTP com uma fonte externa, autenticado, e guardar a
 * resposta crua. Ele **não** sabe o que aquela resposta significa — traduzir
 * para o vocabulário do domínio é trabalho do normalizador, do outro lado da
 * fronteira. Ver [ADR-0008](../../../docs/adr/0008-coletores-como-folha.md).
 *
 * A definição é declarativa: um objeto de dados com uma função `request`. Nada
 * de classe com estado, porque um coletor é uma descrição, não um processo. Quem
 * executa é o `CollectorRunner` — e é lá que moram cache, rate limit,
 * backoff e redação.
 */

/**
 * `vendor.site.nome` — `camara.dados-abertos.deputados`.
 *
 * O tipo garante a forma de três segmentos em literais; o formato completo
 * (minúsculas, hífens, o site do meio batendo com o campo `site`) é verificado
 * pelo registry, em runtime.
 */
export type CollectorId = `${string}.${string}.${string}`;

/**
 * Métodos que um coletor pode usar.
 *
 * `PATCH` e `DELETE` não estão aqui, e essa ausência é a
 * [ADR-0007](../../../docs/adr/0007-coleta-somente-leitura.md) escrita no sistema
 * de tipos: *não é filtro, é ausência*. Esta plataforma lê fontes; não escreve
 * nelas.
 *
 * `POST` fica porque alguns endpoints de **leitura** exigem corpo — buscas com
 * filtro complexo, agregadores. Quem pode usá-lo é decidido em
 * `SAFE_POST_COLLECTORS`, e a lista nasce vazia.
 */
export type HttpMethod = 'GET' | 'POST';

export interface RequestSpec {
  readonly method: HttpMethod;
  /** Caminho relativo ao `baseUrl` do site. Já com os parâmetros substituídos. */
  readonly path: string;
  readonly query?: QueryParams;
  readonly body?: unknown;
  /**
   * O que a fonte devolve. `json` por padrão.
   *
   * `text` existe porque há fontes que só entregam HTML ou CSV.
   * O header `accept` correspondente sai do `SiteProfile`.
   */
  readonly responseType?: 'json' | 'text';
  /**
   * Headers específicos deste coletor. Vencem os do perfil do site.
   *
   * Escotilha de saída, não a regra: o que vale para o site inteiro pertence ao
   * `SiteProfile`. Existe para a rota que destoa do próprio host.
   */
  readonly headers?: Readonly<Record<string, string>>;
}

/**
 * O que a coleta busca: um sujeito específico (uma pessoa, um órgão, uma
 * proposição) ou algo global (uma tabela de referência, um calendário).
 */
export type CollectorScope = 'SUBJECT' | 'GLOBAL';

/** Peso da chamada, para o planejamento de rate limit. */
export type CollectorCost = 'LOW' | 'MEDIUM' | 'HIGH';

/**
 * Nome de uma métrica do domínio, por referência textual.
 *
 * **Por que não um tipo de `packages/core`:** a regra `collectors-e-folha`
 * proíbe este pacote de importar `packages/core`, e
 * `core-nao-conhece-os-outros-pacotes` proíbe o caminho inverso
 * ([ADR-0008](../../../docs/adr/0008-coletores-como-folha.md) vale nos dois
 * sentidos). Os dois lados são folhas; quem conhece ambos é o composition root.
 *
 * O acoplamento não pode ficar solto por isso: quando o catálogo canônico de
 * métricas nascer em `packages/core`, nasce junto o teste que cruza os dois —
 * todo `produces` de todo coletor registrado precisa existir no catálogo.
 */
export type MetricKeyRef = string;

/** Identificador do normalizador que traduz este payload. */
export type NormalizerId = string;

export interface CollectorDefinition<Input = unknown, Payload = unknown> {
  readonly id: CollectorId;
  /** Sobe quando o contrato de request ou de resposta muda. Nunca reutilizado. */
  readonly version: number;
  readonly title: string;
  readonly site: SiteId;
  /**
   * Autenticação que este coletor exige.
   *
   * Pode ser **menos** que a do site (uma rota pública num host autenticado),
   * nunca mais. O registry verifica.
   */
  readonly auth: AuthRequirement;
  readonly scope: CollectorScope;
  /** Parâmetros de entrada, validados antes de qualquer chamada de rede. */
  readonly input: ZodType<Input>;
  request(input: Input): RequestSpec;
  /**
   * Validação **estrita** da resposta.
   *
   * Se a fonte mudar um campo, o coletor falha alto com `PayloadContractError`
   * em vez de produzir `undefined` que vira `NaN` que vira um número
   * errado num dossiê. Use `.strict()`.
   */
  readonly payload: ZodType<Payload>;
  /** Validade do cache, em milissegundos. `0` = sempre buscar de novo. */
  readonly ttlMs: number;
  readonly cost: CollectorCost;
  /**
   * O contrato com o domínio: que métricas este coletor viabiliza.
   *
   * `'QUALITATIVE'` para o que vira evidência textual e nunca alimenta número —
   * documentos, discursos, notícias.
   */
  readonly produces: readonly MetricKeyRef[] | 'QUALITATIVE';
  readonly normalizer?: NormalizerId;
  /**
   * Remove do payload o que não deve ser persistido, antes do snapshot.
   *
   * Existe porque algumas rotas devolvem, junto do dado, **dado pessoal que não
   * é o objeto da análise** — e não há como pedir menos: um registro público
   * pode trazer CPF completo, endereço ou telefone de terceiros no mesmo objeto
   * que o fato que interessa.
   *
   * A regra que este gancho aplica é: *o que não tem uso analítico e tem custo
   * de vazamento não é gravado*. O fato público fica — é o objeto da análise. O
   * dado pessoal acessório sai — nenhum motor jamais vai lê-lo, e um snapshot
   * vira fixture com facilidade demais.
   *
   * O runner aplica **antes** de persistir, e depois de validar: o schema
   * descreve o que a fonte respondeu, este gancho decide o que fica no banco.
   * São perguntas diferentes e ficam separadas de propósito.
   */
  redact?(payload: Payload): unknown;
  /** Pegadinhas herdadas do catálogo. Vale mais que documentação separada. */
  readonly notes?: string;
}

/**
 * Um coletor qualquer, com os tipos de entrada e payload apagados.
 *
 * O registry guarda coletores de formatos diferentes na mesma coleção; quem
 * recupera a tipagem é o chamador, ao executar um coletor concreto.
 *
 * **Mora aqui e não em `registry.ts`** porque descreve um coletor, não um
 * registro deles — e porque a lista `ALL_COLLECTORS` vive no registry enquanto
 * as definições vivem em `collectors/`, o que fazia o tipo fechar um ciclo entre
 * os dois. O `sem-ciclos` do `arch:check` pegou.
 */
export type AnyCollector = CollectorDefinition<unknown, unknown>;

/**
 * Declara um coletor.
 *
 * Existe só para inferência: escrito como objeto literal tipado, o `Input` de
 * `request(input)` teria de ser anotado à mão em cada coletor.
 */
export function defineCollector<Input, Payload>(
  definition: CollectorDefinition<Input, Payload>,
): CollectorDefinition<Input, Payload> {
  return definition;
}
