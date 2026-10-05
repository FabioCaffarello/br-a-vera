import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  /**
   * Os workspaces internos são consumidos como TypeScript de fonte: o `exports`
   * de cada `package.json` aponta para `./src/*.ts`, e não existe passo de
   * build. Sem transpilar aqui, o Next tenta carregar `.ts` cru e quebra.
   */
  transpilePackages: ['@br-a-vera/core', '@br-a-vera/composition'],

  /**
   * Ficam fora do bundle do servidor e são carregados pelo Node em runtime.
   *
   * `@libsql/client` tem binário nativo, e os coletores só existem em processo
   * Node (ADR-0008). Empacotar qualquer um dos dois dá erro em runtime, não em
   * build — por isso a lista é explícita.
   */
  serverExternalPackages: ['@libsql/client', '@br-a-vera/collectors'],

  /**
   * O `next dev` escreve um `AGENTS.md`/`CLAUDE.md` próprio aqui a cada
   * execução. Desligado: as instruções para agentes deste repositório são as do
   * `CLAUDE.md` da raiz, escritas por quem trabalha nele — um arquivo que o
   * framework reescreve sozinho não é documentação, é ruído no diff.
   *
   * O que aquele bloco dizia de útil está no README deste workspace.
   */
  agentRules: false,
};

export default nextConfig;
