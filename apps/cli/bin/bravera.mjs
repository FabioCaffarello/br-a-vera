#!/usr/bin/env node
// Shim do binário `bravera`.
//
// O CLI roda direto do fonte TypeScript via tsx — não há passo de build, pelo
// mesmo motivo dos pacotes do workspace (ver ADR-0001). Empacotar um binário de
// verdade só faz sentido quando houver distribuição; isto é uma ferramenta local.
//
// Precisa ser JS, e não um shim de shell: o npm instala este arquivo como um
// symlink em node_modules/.bin, e `dirname $0` resolveria para lá. O Node, por
// padrão, resolve o symlink do módulo principal para o caminho real, então o
// import relativo abaixo aponta para o lugar certo.
import { register } from 'tsx/esm/api';

register();
await import('../src/main.ts');
