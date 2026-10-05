import type { AnyCollector, CollectorId, CollectorScope } from './collector';
import {
  CollectorNotFoundError,
  DuplicateCollectorError,
  InvalidCollectorError,
} from './errors';
import { DEFAULT_SITE_PROFILES, type SiteId, type SiteProfiles } from './sites';

export type { AnyCollector } from './collector';

/**
 * `vendor.site.nome`: minúsculas, dígitos e hífen dentro de cada segmento.
 * Exatamente três segmentos — `vendor.site.nome`, como `camara.dados-abertos.deputados`.
 */
const ID_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*(?:\.[a-z0-9]+(?:-[a-z0-9]+)*){2}$/;

/**
 * Os únicos coletores autorizados a usar `POST`.
 *
 * **A lista está vazia, e isso é a decisão — não um estado transitório.** A
 * coleta é somente leitura: esta plataforma consulta fontes, não escreve nelas.
 * Ver [ADR-0007](../../../docs/adr/0007-coleta-somente-leitura.md).
 *
 * `POST` continua existindo em `HttpMethod` porque alguns endpoints de
 * **leitura** exigem corpo — buscas com filtro complexo, agregadores. A forma do
 * tipo é o contrato do transporte; é aqui que a política mora.
 *
 * **Acrescentar item a esta lista exige justificativa explícita no PR**, com a
 * verificação que sustenta a afirmação de que o endpoint não muta.
 */
export const SAFE_POST_COLLECTORS: readonly string[] = [];

/**
 * Catálogo de coletores conhecidos.
 *
 * Registrar valida a definição na hora. Isso é deliberado: um coletor mal
 * declarado precisa quebrar no boot, com o motivo, e não na primeira coleta
 * noturna — quando o sintoma seria um snapshot faltando e ninguém olhando.
 *
 * O registry não executa nada. Quem executa é o `CollectorRunner`.
 *
 * Os perfis entram pelo construtor porque a validação do `site` de cada
 * coletor é contra a tabela de fontes conhecidas — um coletor de um site sem
 * perfil quebraria na primeira coleta, e não no boot.
 */
export class CollectorRegistry {
  private readonly definitions = new Map<string, AnyCollector>();

  constructor(private readonly profiles: SiteProfiles = DEFAULT_SITE_PROFILES) {}

  register(...definitions: readonly AnyCollector[]): this {
    for (const definition of definitions) {
      this.assertValid(definition);

      if (this.definitions.has(definition.id)) {
        throw new DuplicateCollectorError(definition.id);
      }

      this.definitions.set(definition.id, definition);
    }

    return this;
  }

  has(id: CollectorId | string): boolean {
    return this.definitions.has(id);
  }

  get(id: CollectorId | string): AnyCollector {
    const definition = this.definitions.get(id);

    if (definition === undefined) {
      throw new CollectorNotFoundError(id, this.ids());
    }

    return definition;
  }

  /** Ordenado por id: a saída do `doctor` e dos planos precisa ser estável. */
  list(): readonly AnyCollector[] {
    return [...this.definitions.values()].sort((a, b) => a.id.localeCompare(b.id));
  }

  ids(): readonly string[] {
    return this.list().map((definition) => definition.id);
  }

  bySite(site: SiteId): readonly AnyCollector[] {
    return this.list().filter((definition) => definition.site === site);
  }

  byScope(scope: CollectorScope): readonly AnyCollector[] {
    return this.list().filter((definition) => definition.scope === scope);
  }

  get size(): number {
    return this.definitions.size;
  }

  private assertValid(definition: AnyCollector): void {
    const { id } = definition;

    if (!ID_PATTERN.test(id)) {
      throw new InvalidCollectorError(
        id,
        'o id precisa ser `vendor.site.nome`, em minúsculas, com hífen dentro dos segmentos.',
      );
    }

    // O segundo segmento é o site. Um coletor com o id de uma fonte e o `site`
    // de outra compila, coleta do host errado, e só aparece como dado estranho
    // semanas depois.
    const siteSegment = id.split('.')[1];
    if (siteSegment !== definition.site) {
      throw new InvalidCollectorError(
        id,
        `o site no id ("${siteSegment}") não bate com o campo site ("${definition.site}").`,
      );
    }

    if (!Number.isInteger(definition.version) || definition.version < 1) {
      throw new InvalidCollectorError(id, 'a versão precisa ser um inteiro a partir de 1.');
    }

    if (!Number.isFinite(definition.ttlMs) || definition.ttlMs < 0) {
      throw new InvalidCollectorError(id, 'o ttlMs precisa ser um número não negativo.');
    }

    if (definition.produces !== 'QUALITATIVE' && definition.produces.length === 0) {
      throw new InvalidCollectorError(
        id,
        'um coletor que não produz métrica precisa se declarar QUALITATIVE — ' +
          'lista vazia é coletor sem contrato com o domínio.',
      );
    }

    // Um coletor pode exigir menos autenticação que o site (rota pública em
    // host autenticado), nunca outra coisa.
    const site = this.profiles[definition.site];
    if (site === undefined) {
      throw new InvalidCollectorError(
        id,
        `o site "${definition.site}" não tem perfil em DEFAULT_SITE_PROFILES.`,
      );
    }
    if (definition.auth !== 'NONE' && definition.auth !== site.auth) {
      throw new InvalidCollectorError(
        id,
        `pede auth "${definition.auth}", mas o site ${site.id} autentica por "${site.auth}".`,
      );
    }
  }
}

/**
 * Coletores que existem hoje: nenhum. A lista é o ponto de extensão único —
 * acrescentar coletor é editar esta linha, e o registry, o `doctor` e o runner
 * enxergam sozinhos.
 */
export const ALL_COLLECTORS: readonly AnyCollector[] = [];

export function createCollectorRegistry(
  definitions: readonly AnyCollector[] = ALL_COLLECTORS,
  profiles: SiteProfiles = DEFAULT_SITE_PROFILES,
): CollectorRegistry {
  return new CollectorRegistry(profiles).register(...definitions);
}
