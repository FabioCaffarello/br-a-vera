import 'server-only';

import { getContainer, type Container } from '@br-a-vera/composition';

/**
 * A única porta da web para o container de injeção de dependência.
 *
 * `server-only` lança se este módulo entrar num bundle de cliente — e ele
 * arrasta o container inteiro junto: conexão libsql, repositórios, casos de
 * uso. Um `'use client'` distraído no topo de um componente que resolve um use
 * case mandaria tudo isso para o browser.
 *
 * O guard mora aqui, e **não** no barrel de `@br-a-vera/composition`, por um
 * motivo verificável: `server-only` resolve para um módulo que lança quando não
 * há a condição `react-server` — que é exatamente o caso do `bravera`,
 * rodando em Node puro. Pô-lo no barrel compartilhado mataria o CLI no import.
 *
 * O gate correspondente em tempo de build é a regra
 * `componente-nao-alcanca-o-container` do dependency-cruiser: componente recebe
 * dado por prop, não monta dependência.
 */
export function appContainer(): Promise<Container> {
  return getContainer();
}
