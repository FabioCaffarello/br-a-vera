import type { CliError } from './errors';

export interface WritableLike {
  write(chunk: string): unknown;
}

/**
 * Saída do CLI. Todo comando escreve por aqui — nada usa `console.log`.
 *
 * Duas modalidades, e a distinção é rígida: em `--json` o stdout contém
 * **exclusivamente** um documento JSON, para poder ser canalizado para `jq`
 * sem filtro. Texto humano, quando existe, vai para stderr.
 */
export interface Reporter {
  readonly json: boolean;
  /** Texto para leitura humana. Suprimido em modo JSON. */
  line(text?: string): void;
  /** Documento estruturado. Impresso apenas em modo JSON. */
  emit(payload: unknown): void;
  /**
   * Conteúdo de arquivo, sem enfeite e sem quebra acrescentada.
   *
   * ⚠️ **Existe para `bravera <comando> --markdown > arquivo.md` funcionar**, e é
   * a única saída que não é nem *"texto para humano"* nem *"documento estruturado"*:
   * é **o arquivo**. `line` acrescenta `\n` e some em modo JSON; `emit` embrulha
   * em JSON.
   *
   * ⚠️ **Suprimido em `--json`, como o `line`** — senão um export em Markdown
   * quebraria o contrato de que o stdout contém exclusivamente um documento JSON.
   * Em modo JSON o próprio documento vai pelo `emit`.
   */
  raw(body: string): void;
  /** Erro. Sempre em stderr, nas duas modalidades. */
  fail(error: CliError): void;
}

export function createReporter(options: {
  json: boolean;
  stdout: WritableLike;
  stderr: WritableLike;
}): Reporter {
  const { json, stdout, stderr } = options;

  return {
    json,

    line(text = '') {
      if (json) return;
      stdout.write(`${text}\n`);
    },

    emit(payload) {
      if (!json) return;
      stdout.write(`${JSON.stringify(payload, null, 2)}\n`);
    },

    raw(body) {
      if (json) return;
      stdout.write(body);
    },

    fail(error) {
      if (json) {
        stderr.write(
          `${JSON.stringify(
            {
              error: error.message,
              exitCode: error.exitCode,
              details: error.details,
              hint: error.hint ?? null,
            },
            null,
            2,
          )}\n`,
        );
        return;
      }

      stderr.write(`\nerro: ${error.message}\n`);
      for (const detail of error.details) {
        stderr.write(`  ${detail}\n`);
      }
      if (error.hint !== undefined) {
        stderr.write(`\n${error.hint}\n`);
      }
    },
  };
}
