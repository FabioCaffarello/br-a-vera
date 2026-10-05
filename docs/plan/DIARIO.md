# DIÁRIO — como se chegou até aqui

> **Append-only.** Uma entrada por bloco de trabalho, a mais recente embaixo. Nada aqui é reescrito:
> uma afirmação que se mostrou errada ganha uma entrada nova que a corrige, e a antiga fica — o
> raciocínio que errou também é registro.

---

## 2026-10-04 — A fundação herdada do marketflix (Fase 0)

**O ponto de partida.** O repositório foi copiado por inteiro do marketflix (`FabioCaffarello/marketflix`,
branch `refactor/application`, commit `f091412`), um sistema privado de *investment intelligence*
que estava na Fase 6, com cerca de 170 mil linhas: 12 contextos de negócio, 38 migrations, coletores
e autenticação SSO da AUVP, um `legacy/` em quarentena e uns 30 mil linhas de documentação de plano.

**A decisão** ([ADR-0002](../adr/0002-fundacao-herdada-do-marketflix.md)): ficar com a arquitetura e
remover tudo o que é estritamente do marketflix **antes** de desenhar o domínio político. As três
perguntas que o dono respondeu antes do corte:

```
histórico git          novo — um commit inicial, sem remoto; o marketflix guarda o dele
nomes                  @br-a-vera/* para os pacotes, `bravera` para o binário
evidence, agent, fila  removidos agora, com o que ensinaram em PADROES-HERDADOS.md
documentação           recomeçada só com o genérico; nada de docs/_herdado/
```

**O que saiu:** os contextos `agent`, `analysis`, `asset`, `evidence`, `market-data`, `methodology`,
`portfolio`, `ranking`, `research`, `thesis`, `valuation` e `watchlist`; as 38 migrations
(regeneradas numa só, com `app_metadata`); os coletores `analitica` e `carteira`, a autenticação
(SSO Keycloak, Playwright, lock de login, arquivos de credencial) e a detecção de deriva de contrato;
os módulos do composition root; os golden tests; 15 dos 17 comandos do CLI; 10 das 12 telas da web;
`tools/discovery`, `tools/legacy`, `tools/e2e`; os VOs financeiros do kernel; o `playwright` e o
`@anthropic-ai/sdk` das dependências; toda a documentação.

**O que mudou de forma, em vez de sair:**

- **A coleta foi generalizada.** `SiteId` era uma união fechada dos seis hosts da AUVP; virou `string`,
  com a tabela de perfis injetável e vazia por padrão. As cinco credenciais nomeadas por produto
  (`ANALITICA_COOKIE`, `CARTEIRA_TOKEN`…) viraram quatro modos (`NONE`, `BEARER`, `API_KEY`,
  `COOKIE`), e o `CredentialStore` passou a guardar credencial **por site** — a garantia de que a
  credencial de uma fonte nunca vai para outro host deixou de depender de um `switch` por produto.
  O double-submit de XSRF, que era regra da Analítica, virou opção de perfil (`xsrfDoubleSubmit`).
  `AuvpHttpClient` → `HttpClient`, `AuvpApiError` → `SourceHttpError`,
  `AuvpSessionExpiredError` → `SessionExpiredError`. O registry passou a validar o site do coletor
  contra a tabela de perfis que recebe.
- **O `databaseCheck` aceita a pasta de migrations por parâmetro.** O teste do "banco atrasado"
  truncava a última migration do journal real — com uma migration só, não sobrava nada para aplicar.
  Agora ele aplica todas e compara com um journal que tem uma a mais.
- **Os gates calibrados para o marketflix foram recalibrados**, sem perder a guarda contra
  vacuidade: o `schema-barrel` e o `schema-parity` exigiam mais de 10 tabelas; o
  `coverage-exclusions` exigia ao menos 10 arquivos escondidos (agora prova o predicado contra um
  caminho sintético); o teste de comandos documentados exigia mais de 50 comandos.
- **As fixtures do `arch:test`** usavam `analysis` e `valuation` como contextos fictícios; viraram
  `contexto-a` e `contexto-b`. A regra `legacy-fora-do-grafo` saiu junto com o `legacy/`: são 14
  regras, todas provadas.

**Uma pegadinha de ambiente, achada no caminho:** o `~/.npmrc` da máquina aponta para um Verdaccio
em `localhost:4874`, fora do ar, e o primeiro `npm install` ficou preso em retentativas de
`ECONNREFUSED`. O `.npmrc` do repositório agora fixa o registry público; o lockfile tem zero URLs de
`localhost`.

**O que a limpeza dos comentários achou.** Depois do corte, dois agentes varreram os arquivos
mantidos atrás de exemplos e histórico do marketflix (tickers, "Fase N", "PR 1.23", "doc 05 §5.4").
No caminho, apareceram três coisas que não eram comentário:

- **Um defeito da mesma família da armadilha nº 6.** O `measurement-json.ts` não gravava nem lia o
  endereço de um fato `DECLARED` — e `Provenance.of` recusa `DECLARED` sem ele, então toda medida
  declarada explodiria ao ser relida. Nunca apareceu no marketflix porque nenhum resultado congelado
  carregava um fato declarado. Corrigido, com o primeiro spec de round-trip por origem
  (`measurement-json.spec.ts`). O campo, que se chamava `ledgerRef` por causa do livro-razão, virou
  `recordRef`.
- **A meta de 95% em `domain/` reprovava em silêncio**: 93,62%. `calendar-day.ts` e
  `measurement-value.ts` só eram exercitados pelos normalizadores e pela carteira, que saíram. O
  `test:coverage` não está no `verify`, e o corte teria passado sem que ninguém notasse. Os dois
  ganharam spec; `shared/domain` está em 100% de statements.
- **Um teste prometido que não existia**: o comentário de `MIN_NODE_VERSION` dizia que um teste o
  amarrava ao `engines.node` da raiz. Agora existe, em `version.spec.ts`.

**Como fechou:** `npm run verify` verde (71 arquivos, 783 testes); `npm run test:coverage` verde;
`npm run build:web` verde; `bravera db migrate` e `bravera doctor` rodados de verdade, com um único
`PENDING`, o de Coletores.
