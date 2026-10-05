import { APP_NAME, APP_VERSION } from '@br-a-vera/composition';

/**
 * O CLI não tem versão própria: é a mesma aplicação, na borda do terminal.
 * A fonte única está em `packages/composition/src/version.ts`, porque esse
 * número acaba gravado no banco pelas migrations.
 */
export const CLI_NAME = APP_NAME;
export const CLI_VERSION = APP_VERSION;
