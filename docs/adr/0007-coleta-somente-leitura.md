# ADR-0007 — A coleta é somente leitura

**Status:** aceito · **Data:** 2026-10-04 (generaliza a ADR-0008 do marketflix)

## Contexto

A plataforma consulta fontes externas: portais de dados abertos, APIs públicas, sistemas que exigem
chave. Algumas dessas fontes também têm rotas de **escrita** — protocolar, registrar, manifestar,
alterar cadastro. Uma requisição de escrita disparada por engano — por um agente, por um retry, por
um coletor copiado de outro com o método trocado — produz efeito no sistema de outra pessoa, e
possivelmente em nome de quem opera a plataforma.

O projeto de origem tomou a mesma decisão contra a corretora que consultava, e ela se mostrou
certa: uma rota descrita como "só calcula" tinha, na documentação de quem a usou, o aviso de que
podia registrar o último valor calculado.

## Decisão

**Não existe coletor de escrita.** A garantia é ausência no código, não filtro em runtime.

- `HttpMethod` só tem `GET` e `POST` — `PATCH` e `DELETE` não existem no tipo.
- `POST` existe porque há endpoints de **leitura** que exigem corpo. Quem pode usá-lo está em
  `SAFE_POST_COLLECTORS` (`packages/collectors/src/registry.ts`), **e a lista nasce vazia**.
- O `CollectorRunner` recusa qualquer método diferente de `GET` para coletor fora da lista **antes de
  tocar a rede** (`WriteMethodBlockedError`). A trava mora no runner, e não no registry, porque o
  método sai de `request(input)` — é decidido por chamada — e o runner é o ponto por onde toda coleta
  passa.
- **Acrescentar um item à lista exige justificativa no PR**, com a verificação que sustenta a
  afirmação de que o endpoint não muta.

## Consequências

**Positivas:** impossível a plataforma, ou um agente rodando dentro dela, alterar o estado de uma
fonte; a superfície de risco de um bug de fila ou de um retry fica limitada a leituras.

**Negativas:** uma fonte cuja busca só existe por `POST` exige o processo de justificativa antes do
primeiro coletor; escrita, se um dia fizer sentido, exige reabrir esta decisão por outro ADR, com
confirmação humana por operação.
