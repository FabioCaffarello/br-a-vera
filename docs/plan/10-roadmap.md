# 10 — Roadmap

> **Como ler.** Cada PR tem um número `F.N` — fase e ordem. A marca `✅` na coluna de descrição diz
> que ele chegou. ⚠️ **Um gate lê essa marca**: o `forward-references.spec.ts` reprova comentário de
> código que prometa um PR já marcado (*"entra no PR 0.3"*, quando o 0.3 já entrou). Marque `✅` no
> mesmo PR que entrega.
>
> Número de fase só para fase aprovada. O que ainda é ideia fica em **Fase 1** sem numeração de PR
> até ser decidido.

---

## Fase 0 — Fundação herdada

Copiar o marketflix e remover tudo o que é estritamente dele, deixando a camada reaproveitável
([ADR-0002](../adr/0002-fundacao-herdada-do-marketflix.md)).

| PR | Entrega |
|----|---------|
| 0.1 | ✅ Remoção dos 12 contextos de negócio, das 38 migrations, do `legacy/`, dos coletores e da autenticação da AUVP, dos golden tests e do E2E de fluxos. Migration inicial regenerada só com `app_metadata` |
| 0.2 | ✅ Kernel `shared` sem os VOs financeiros (`Ticker`, `AssetType`, `Score`, `ThresholdSpec`, `MetricSeries`, dimensões de ranking e encaixe) |
| 0.3 | ✅ Coleta generalizada: `SiteId` aberto, `SiteProfile` com autenticação `NONE`/`BEARER`/`API_KEY`/`COOKIE`, `CredentialStore` por site, `HttpClient`, `SessionExpiredError`, `SourceHttpError`; tabela de fontes e catálogo de coletores vazios |
| 0.4 | ✅ Composition root, CLI (`doctor`, `db`) e web (`/`, `/health`) reduzidos à fundação; rename `@marketflix/*` → `@br-a-vera/*`, binário `bravera`, `BRAVERA_DB_URL` |
| 0.5 | ✅ Documentação recomeçada: `CLAUDE.md`, `README`, este roadmap, `ESTADO`, `DIARIO`, `ARMADILHAS`, `IDS`, `PADROES-HERDADOS` e as ADRs 0001–0009 |
| 0.6 | ✅ Repositório sem remoto, com histórico novo (um commit inicial) e `.npmrc` fixando o registry público |

**Critério de saída:** `npm run verify` verde; `bravera doctor` sem `FAIL`; nenhuma referência ao
domínio de investimento no código, só nos registros históricos (`DIARIO`, ADR-0002,
`PADROES-HERDADOS`). ✅ **cumprido.**

---

## Fase 1 — O domínio político (a desenhar)

Nada aqui está decidido. É a lista de perguntas que o desenho precisa responder antes do primeiro PR
numerado — e o contexto do projeto `brasil-a-vera` entra como insumo.

- **O sujeito.** Quem é analisado — parlamentar, candidato, partido, órgão, fornecedor — e qual é a
  identidade estável de cada um entre fontes (CPF, id da Câmara, id do TSE, CNPJ).
- **As fontes.** Quais entram primeiro (dados abertos da Câmara e do Senado, TSE, Portal da
  Transparência, diários oficiais), o que cada uma exige (chave de API, limites), e o que cada uma
  publica com que cadência.
- **O fato.** O vocabulário canônico (o equivalente do catálogo de métricas) e quais fatos são
  numéricos — gasto, patrimônio declarado, doação, presença, votação — e quais são documentais.
- **A conclusão.** O que um motor determinístico calcula (evolução patrimonial, concentração de
  fornecedores, coerência de votação) e o que é interpretação.
- **O julgamento.** O que é o parecer humano de diligência, como ele é versionado e o que o reabre.
- **Dados pessoais.** O que se guarda de terceiros que aparecem nos registros públicos, e o que o
  gancho `redact` do coletor remove antes do snapshot.

Os padrões que o marketflix usou para perguntas parecidas estão em
[PADROES-HERDADOS](./PADROES-HERDADOS.md).
