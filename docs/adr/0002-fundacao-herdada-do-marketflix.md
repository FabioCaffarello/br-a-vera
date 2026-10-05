# ADR-0002 — A fundação é herdada do marketflix; o domínio, não

**Status:** aceito · **Data:** 2026-10-04

## Contexto

O br-a-vera vai ser uma plataforma de análise e diligência política. Antes dele existiu o
**marketflix**, um sistema privado de *investment intelligence* que chegou à Fase 6 com uma
arquitetura auditada: monólito modular, procedência obrigatória no tipo, motores determinísticos,
gates de fronteira provados contra violação deliberada, CLI sem IA e cockpit Next.js.

As duas plataformas compartilham a pergunta de fundo — *como afirmar algo sobre o mundo sem
inventar, e mostrando de onde veio* — e quase nada do vocabulário: ticker, valuation, carteira,
dividendos e ranking de oportunidade não têm equivalente em diligência política.

Havia três caminhos: começar do zero, copiar o marketflix e adaptar o domínio por cima, ou copiar e
**remover o domínio inteiro** antes de desenhar o novo.

## Decisão

**Copiar o marketflix e remover tudo o que é estritamente dele, antes de pensar no domínio novo.**

Fica — a fundação, que é o que se reaproveita:

- o monorepo e as fronteiras ([ADR-0001](./0001-monorepo-workspaces.md)), com as 14 regras do
  `arch:check` e o `arch:test` que prova cada uma;
- o kernel `packages/core/src/shared`: `Entity`, `AggregateRoot`, eventos, `Either`, Notification
  Pattern ([ADR-0005](./0005-zod-com-notification-pattern.md)), `Money`/`Decimal`/`Percentage`/
  `Ratio`/`Period`, `Measurement` com `Provenance` ([ADR-0006](./0006-provenance-obrigatoria.md)),
  repositório em memória e unidade de trabalho libsql ([ADR-0004](./0004-drizzle-libsql.md));
- o composition root: container de DI ([ADR-0003](./0003-di-manual-sem-nestjs.md)), resolução do
  banco e das migrations pela raiz do repositório, diagnóstico compartilhado entre `doctor` e `/health`;
- a camada de coleta, **generalizada**: perfil de site e credencial por site deixaram de ser os
  hosts da AUVP e viraram dado ([ADR-0007](./0007-coleta-somente-leitura.md),
  [ADR-0008](./0008-coletores-como-folha.md));
- o CLI (`doctor`, `db`) e a web (`/`, `/health`), com o mapeamento de erro das duas bordas;
- os gates: `verify`, `lint:test`, a regra de ponto flutuante, `forward-references`, o teste que
  exige todo comando documentado no `CLAUDE.md`, a meta de cobertura do domínio.

Sai — o domínio de investimento e o que só existia por causa dele:

- os 12 contextos de negócio (`asset`, `market-data`, `methodology`, `analysis`, `valuation`,
  `evidence`, `thesis`, `research`, `agent`, `watchlist`, `ranking`, `portfolio`) e as 38 migrations;
- os coletores e a autenticação da AUVP (SSO com Playwright, cookies por produto, catálogo de rotas);
- os VOs financeiros do kernel (`Ticker`, `AssetType`, `Score`, `ThresholdSpec`, `MetricSeries`,
  dimensões de ranking e encaixe);
- o `legacy/` (o mcp-auvp em quarentena), os golden tests, o E2E de fluxos e toda a documentação de
  plano, metodologia e decisão do marketflix;
- o histórico git: o br-a-vera começa com um commit inicial, sem remoto.

**Mesmo o que é conceitualmente útil para diligência saiu**: a trilha de evidência conferida contra o
payload, o agente com validador anti-fabricação, a fila de coleta com worker e a tese versionada. Os
quatro estavam amarrados a `Ticker` e ao ativo, e generalizá-los agora seria decidir o domínio novo
por acidente. O que eles ensinaram está em [`PADROES-HERDADOS.md`](../plan/PADROES-HERDADOS.md), para
ser recriado sob o domínio novo, quando ele existir.

## Consequências

**Positivas:** o domínio político nasce sem herdar vocabulário errado; a fundação chega auditada,
com gates que provam o que prometem; nenhuma abstração "genérica" foi inventada antes de existir
um segundo caso concreto.

**Negativas:** capacidades prontas foram apagadas e vão ser reescritas (a trilha de evidência, o
agente); o histórico que explicava cada decisão ficou no repositório do marketflix, e não aqui —
quem quiser o *porquê* de uma regra herdada precisa ir até lá; os comentários herdados ainda podem
carregar ecos do domínio antigo, que se corrigem conforme aparecerem.

## Alternativas rejeitadas

- **Começar do zero.** Jogaria fora o que mais custou: as fronteiras provadas, a procedência no tipo,
  os gates. Seria refazer o marketflix até a Fase 1 para chegar no mesmo lugar.
- **Copiar e adaptar o domínio por cima** (`asset` → `parlamentar`, `valuation` → `score`). Herdaria
  formas desenhadas para outra pergunta. Uma diligência não é uma valuation, e um agregado
  renomeado continua carregando as invariantes do domínio de onde veio.
