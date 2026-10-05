# Padrões herdados — o que saiu do código e não deve sair da memória

> **O que este documento é.** A fundação do br-a-vera veio do marketflix, e o domínio dele ficou para
> trás ([ADR-0002](../adr/0002-fundacao-herdada-do-marketflix.md)). Parte do que saiu era financeiro
> só no vocabulário: a forma resolvia um problema que uma plataforma de diligência também vai ter.
> Este arquivo lista essas formas, para que sejam **recriadas sob o domínio novo** — e não copiadas
> com o vocabulário antigo dentro.
>
> ⛔ **Nada aqui é decisão.** É um catálogo de soluções que já funcionaram uma vez, com o problema que
> cada uma resolve. Quem decide se uma delas entra, e em que forma, é o desenho do domínio político —
> com ADR própria quando entrar.
>
> **Onde está o código original:** repositório `FabioCaffarello/marketflix`, branch
> `refactor/application`, commit `f091412` (2026-10-04). Os caminhos abaixo são relativos a ele.

---

## 1. A trilha de evidência conferida contra o payload

**Problema.** Uma afirmação num dossiê precisa apontar para onde está escrita — e "aponta" não pode
ser um link que ninguém confere.

**A forma.** Uma `Evidence` tem `claim`, `excerpt` e um endereço. Uma evidência `DATA` carrega o
snapshot e um **JSON Pointer**, e é **conferida contra o payload antes de gravar**: o `excerpt` tem
de bater com o valor naquele ponteiro, ou a gravação é recusada. Sem endereço (`sourceRef` ou
`externalRef`) só existe `HUMAN_NOTE`, e só um humano a assina. Um `BrowseSnapshotsUseCase` mostrava
o payload e os endereços citáveis, sem gravar nada.

**Por que importa aqui.** É o coração de uma diligência: cada afirmação sobre um agente público
ligada ao trecho exato do documento ou do dado aberto de onde ela sai.

**Onde:** `packages/core/src/evidence/`, `apps/cli/src/commands/evidence.ts`,
`packages/composition/src/evidence-excerpt.contract-spec.ts`.

## 2. O agente que não inventa fato

**Problema.** Um modelo de linguagem resume bem e inventa com a mesma fluência.

**A forma.** Saída forçada por schema (Zod), e um **validador anti-fabricação**
(`agent/domain/fabrication-check.ts`): todo numeral em campo textual tem de casar com um fato
entregue, com um período coberto, com um excerpt de evidência ou com uma premissa declarada — senão a
saída é recusada e o modelo tenta de novo, recebendo o motivo. O `AgentService` **não recebe
repositório nenhum**: o contexto é montado fora (`AgentContextAssembler`) e entregue pronto, então a
separação entre o que o modelo vê e o que o sistema sabe é física. `--dry-run` mostrava o pacote que
iria ao modelo, sem gastar. Uma segunda leitura, adversarial (o *bear case*), revisava a primeira.

**Por que importa aqui.** Uma narrativa política gerada por modelo sem esse validador é um vetor de
difamação. O equivalente de `INSUFFICIENT_EVIDENCE` — "não há base para afirmar" — é um resultado
legítimo, e não uma falha.

**Onde:** `packages/core/src/agent/`, `packages/composition/src/modules/agent-context.adapter.ts`.

## 3. A fila de coleta com worker no CLI, e a tela que admite quando ninguém consome

**Problema.** A web não tem processo longo; a coleta tem.

**A forma.** `IngestionJob` no banco, com **claim atômico** e um job por vez; o worker é do CLI
(`collect worker`), e a web só enfileira. Um registro de workers vivos permite à tela dizer a
verdade: um job sem worker fica `PENDING` para sempre, e a `/fila` mostra isso **com o comando ao
lado**, em vez de girar um spinner (ADR-0016 do marketflix).

**Onde:** `packages/core/src/market-data/application/ingestion/`,
`packages/composition/src/modules/ingestion-worker.service.ts`, `apps/web/src/app/fila/`.

## 4. Snapshot cru, fato canônico, normalizador no meio

**Problema.** A fonte muda de forma sem aviso, e o fato do domínio precisa continuar estável.

**A forma.** `DataSnapshot` guarda o payload cru e imutável (o sink do runner); um **normalizador**
traduz para fatos canônicos com procedência (`MarketFact` com `Measurement`); um catálogo de chaves
canônicas (`MetricKey`) é cruzado com o `produces` de cada coletor por um teste — uma métrica
prometida que nenhum normalizador produz falha o gate. A **cadência** de cada fato vem declarada pela
fonte, no catálogo, e nunca é inferida (ADR-0012 do marketflix). Uma matriz de cobertura respondia
mecanicamente à pergunta "a fonte entrega X?".

**Onde:** `packages/core/src/market-data/`, `packages/composition/src/normalizer-coverage.contract-spec.ts`.

## 5. A deriva de contrato, medida

**Problema.** O schema estrito pega um campo novo; não pega uma rota que deixou de responder o que o
catálogo promete.

**A forma.** `doctor --routes <sujeito>` comparava o catálogo versionado da fonte com o que a última
coleta respondeu, com severidade `FAIL` / `WARN` / `INFO` e uma taxonomia de anomalias.

**Onde:** `packages/collectors/src/discovery/contract-drift.ts`, `docs/collectors/realidade-da-fonte.md`.

## 6. Julgamento versionado: imutável na versão, vigilante na raiz

**Problema.** Um julgamento humano precisa ser citável depois, e precisa ser revisto quando o mundo
muda.

**A forma.** A tese do marketflix era uma raiz com **versões imutáveis** (publicar cria a versão
N+1; nada se edita) e **vigilância mutável na raiz**: invalidadores observados a cada ingestão,
cadência de revisão, gatilhos com desfecho (`DISMISSED`, `REVISED`) e motivo obrigatório (ADR-0014
do marketflix). `export` e `publish` faziam round-trip — o `publish` aceitava de volta o que o
`export` produzia. Publicar era **o gate humano**: o único caminho pelo qual julgamento entrava no
sistema.

**Por que importa aqui.** Um parecer de diligência é exatamente isso: datado, assinado, imutável, e
reaberto quando surge fato novo.

**Onde:** `packages/core/src/thesis/`.

## 7. Regra versionada em código, com checksum

**Problema.** "O sujeito mudou" e "a minha régua mudou" produzem a mesma diferença na tela.

**A forma.** A metodologia vive em código, com versão semântica e **checksum**; ativar uma versão
supersede a anterior; todo resultado grava a versão e o conjunto de snapshots que o produziram, e
reexecutar sobre a mesma entrada dá exatamente o mesmo resultado. `methodology impact A B` media o
delta entre duas réguas sem ativar nem gravar (ADR-0007 do marketflix).

**Onde:** `packages/core/src/methodology/`, `packages/core/src/ranking/application/methodology-impact.use-case.ts`.

## 8. A tela nunca finge saber

Quatro formas do mesmo idioma, todas recriáveis:

- **`CompletenessReport`** diz **o que** falta, e não uma fração ("faltam X e Y", nunca "80% completo").
- **`RedFlagCheck`** reporta `NOT_CHECKED` em vez de omitir uma checagem que não pôde rodar.
- **`GuardCheck`** mostra todas as guardas de uma decisão, **inclusive as que passaram**.
- **O ranking** põe quem não pôde ser ordenado numa lista de excluídos, com o comando que falta rodar.

E uma regra de apresentação: **o score nunca esconde o raciocínio** — um `DimensionScore` só existe
com os `CriterionResult` que o compõem, e nenhuma tela exibe decisão sem a decomposição ao lado.

## 9. Golden tests sobre a cadeia inteira

**Problema.** Teste de unidade prova cada motor; não prova que a cadeia `payload → conclusão` continua
produzindo o mesmo resultado.

**A forma.** Um `ReplayGateway` servia payloads gravados como fixture no lugar da rede; a cadeia
inteira rodava sobre eles e o resultado era comparado, campo a campo, com um JSON esperado
versionado. `npm run golden:export` regenerava o esperado — e regenerar era uma decisão revisável no
diff, não um efeito colateral.

**Onde:** `packages/composition/src/golden/`.

## 10. Sessão de pesquisa retomável

**A forma.** `research <sujeito>` amarrava a cadeia inteira (coletar → analisar → … → leitura
qualitativa) numa sessão persistida, passo a passo; `--no-llm` rodava só os passos determinísticos e
marcava a sessão `PARTIAL`; `--resume <id>` continuava de onde parou.

**Onde:** `packages/core/src/research/`.

## 11. Fato declarado é fato

**A forma.** A quinta origem de procedência, `DECLARED` — um fato que uma pessoa testemunhou e
assina —, nasceu para o livro-razão de transações do marketflix, e ficou no kernel porque não tem
nada de financeiro: ela já está em `packages/core/src/shared/domain/provenance/`. O que **saiu** foi o
resto do desenho: o razão append-only, o rascunho editável com `remove` que o razão não tem, e o gate
`publish` que promove rascunho a lançamento e recusa enquanto houver `FAIL` na conferência
(ADR-0018 e doc 18 do marketflix).

**Por que importa aqui.** Transcrever um documento que não tem API — uma declaração em PDF, uma ata —
é o mesmo problema: rascunho conferido por checksums antes de virar registro.

---

## O que **não** veio para cá, de propósito

O vocabulário de investimento — valuation, margem de segurança, preço-teto, carteira, alocação,
proventos, ranking de oportunidade — e as decisões metodológicas que dependiam dele. Nada disso tem
equivalente em diligência política, e trazer a forma junto com o nome é o que a
[ADR-0002](../adr/0002-fundacao-herdada-do-marketflix.md) recusou.
