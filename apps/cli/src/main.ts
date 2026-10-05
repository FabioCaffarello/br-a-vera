#!/usr/bin/env node
import { run } from './run';

/**
 * Ponto de entrada do binário `bravera`.
 *
 * A única responsabilidade aqui é ligar o processo ao `run()` — que é puro o
 * bastante para ser testado de ponta a ponta sem subir um subprocesso.
 */
const exitCode = await run({
  argv: process.argv.slice(2),
  stdout: process.stdout,
  stderr: process.stderr,
});

process.exitCode = exitCode;
