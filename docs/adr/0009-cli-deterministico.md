# ADR-0009 — CLI local e determinístico como porta de entrada de dados

**Status:** aceito · **Data:** 2026-09-02 (herdada do marketflix; revisada em 2026-10-04)

## Contexto

A coleta precisa de coisas que não cabem num request handler HTTP: dezenas de chamadas sujeitas a
rate limit, retomar de onde parou depois de uma falha, rodar em lote sobre um universo inteiro.

E há uma questão de dependência: se a coleta e o cálculo só existirem dentro da aplicação Next, todo
o núcleo passa a depender de um framework web — e reprocessar o universo depois de mudar uma regra
vira uma operação de UI.

## Decisão

`apps/cli` — binário `bravera` — é a **porta de entrada de dados** do sistema, e o caminho de dados
é **livre de IA**. Se um dia houver comandos que chamam modelo, eles moram num namespace próprio e
nunca no caminho `coletar → normalizar → calcular`.

Propriedades exigidas:

- **Determinístico.** Mesma entrada, mesma regra ⟹ mesma saída. O relógio é injetado.
- **Idempotente.** A coleta respeita o TTL por coletor; rodar duas vezes não gera chamada nova.
- **`--dry-run` em tudo que escreve fora do banco local.**
- **Saída dupla.** Humana por padrão; com `--json`, o stdout contém **apenas** o documento JSON e o
  texto humano vai para stderr.
- **Códigos de saída são contrato:** `0` ok · `1` erro · `2` credencial expirada · `3` evidência
  insuficiente · `4` contrato de payload quebrado (`apps/cli/src/exit-codes.ts`).

O CLI e a web compartilham o mesmo container (`packages/composition`) e o mesmo domínio
(`packages/core`). São duas portas sobre um núcleo, não dois sistemas.

Hoje existem `doctor` e `db` (`migrate`, `status`, `backup`, `reset`).

## Consequências

**Positivas:** o núcleo roda headless e sem custo de LLM, o que torna viáveis golden tests e
reprocessamento em lote; o núcleo funciona sem que o Next exista; trabalho longo nunca bloqueia o
dev server.

**Negativas:** um executável a mais para manter e testar; exige `packages/composition` como pacote
próprio; operações que o usuário poderia querer fazer pela UI exigem terminal — a saída conhecida é
a web enfileirar um job que o worker do CLI consome.
