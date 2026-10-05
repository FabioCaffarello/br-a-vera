/**
 * Versão da aplicação.
 *
 * Uma só, no composition root, porque ela é gravada no banco: `runMigrations`
 * registra `schema_initialised_by` com o valor que recebe. Se o CLI e o
 * `instrumentation.ts` da web tivessem cada um a sua, o valor guardado
 * dependeria de quem migrou primeiro — e a pergunta "qual versão criou este
 * schema?" passaria a ter duas respostas.
 *
 * `version.spec.ts` garante que não diverge do `package.json` da raiz.
 */
export const APP_VERSION = '0.0.0';

export const APP_NAME = 'br-a-vera';
