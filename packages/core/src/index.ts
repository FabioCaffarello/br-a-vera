export { PACKAGE_INFO } from './package-info';
export type { PackageInfo } from './package-info';

/**
 * Barrel do domínio.
 *
 * O kernel compartilhado vive em `src/shared/`. Os contextos de negócio entram
 * ao lado dele, em `src/<ctx>/`, quando o domínio for desenhado.
 *
 * Convenção: consumidores importam pelo subpath —
 * `@br-a-vera/core/shared/domain/entity` — e não por este barrel, para não
 * arrastar o domínio inteiro em cada import.
 */
