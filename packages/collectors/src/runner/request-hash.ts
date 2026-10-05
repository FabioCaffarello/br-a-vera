import { createHash } from 'node:crypto';

/**
 * Identidade de uma requisição de coleta.
 *
 * `sha256(collectorId + version + json canônico da entrada)`. É a chave do
 * cache e a identidade do snapshot, e por isso precisa de duas propriedades:
 *
 * - **Estável.** A mesma coleta, feita de novo, tem o mesmo hash — senão o
 *   cache nunca acerta e cada execução gasta rede.
 * - **Sensível à versão.** Subir a `version` do coletor invalida o cache dele
 *   inteiro, que é o que se quer quando o contrato de request ou de resposta
 *   muda: snapshot antigo deixa de ser resposta para a pergunta nova.
 */
export function requestHash(input: {
  collectorId: string;
  collectorVersion: number;
  input: unknown;
}): string {
  return createHash('sha256')
    .update(`${input.collectorId}@${input.collectorVersion}\n${canonicalJson(input.input)}`)
    .digest('hex');
}

/**
 * JSON com ordem de chaves estável.
 *
 * `JSON.stringify` preserva a ordem de inserção, então `{a:1,b:2}` e `{b:2,a:1}`
 * — a mesma coleta, escrita em outra ordem — dariam hashes diferentes e
 * duplicariam snapshot. Ordenar as chaves faz a identidade depender do
 * conteúdo, e não de como o objeto foi montado.
 *
 * `undefined` some, como em `JSON.stringify`: uma entrada opcional omitida e
 * uma passada como `undefined` são a mesma pergunta.
 */
export function canonicalJson(value: unknown): string {
  if (value === undefined) return 'null';
  if (value === null || typeof value !== 'object') return JSON.stringify(value) ?? 'null';

  if (Array.isArray(value)) {
    // Ordem de array é significativa: `[a, b]` não é `[b, a]`.
    return `[${value.map((item) => canonicalJson(item)).join(',')}]`;
  }

  const entries = Object.entries(value as Record<string, unknown>)
    .filter(([, item]) => item !== undefined)
    .sort(([left], [right]) => (left < right ? -1 : left > right ? 1 : 0))
    .map(([key, item]) => `${JSON.stringify(key)}:${canonicalJson(item)}`);

  return `{${entries.join(',')}}`;
}
