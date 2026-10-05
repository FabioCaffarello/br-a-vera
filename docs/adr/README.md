# Architecture Decision Records

Decisões arquiteturais do br-a-vera. Uma decisão registrada aqui só muda por outro ADR que a
supersede — nunca por edição. ADRs supersedidos ficam no lugar, marcados: o raciocínio que se
mostrou errado é parte do histórico.

| ADR | Decisão | Status |
|---|---|---|
| [0001](./0001-monorepo-workspaces.md) | Monorepo com npm workspaces | aceito |
| [0002](./0002-fundacao-herdada-do-marketflix.md) | **A fundação é herdada do marketflix; o domínio, não** | aceito |
| [0003](./0003-di-manual-sem-nestjs.md) | Container de DI manual, sem NestJS nem decorators | aceito |
| [0004](./0004-drizzle-libsql.md) | Drizzle ORM sobre `@libsql/client` | aceito |
| [0005](./0005-zod-com-notification-pattern.md) | Zod preservando o Notification Pattern | aceito |
| [0006](./0006-provenance-obrigatoria.md) | Procedência obrigatória em todo valor | aceito |
| [0007](./0007-coleta-somente-leitura.md) | A coleta é somente leitura | aceito |
| [0008](./0008-coletores-como-folha.md) | A camada de coleta é folha: não conhece domínio nem banco | aceito |
| [0009](./0009-cli-deterministico.md) | CLI local e determinístico como porta de entrada de dados | aceito |

Formato: contexto → decisão → consequências (positivas e negativas) → alternativas rejeitadas.
Consequência negativa não declarada é consequência que vai surpreender depois.

**Sobre o status.** `aceito` significa *implementado e sustentado por gate* — as regras do
`arch:check`, os `CHECK` do banco, os tipos que recusam o que a decisão excluiu. Um ADR fica em
`proposto` enquanto descreve decisão que o código ainda não carrega. Promover status não é editar
decisão; o que só muda por outro ADR é o **conteúdo**.

**Sobre a numeração.** As ADRs 0001, 0003, 0004, 0005 e 0006 mantêm o número e o assunto que tinham
no marketflix — o código herdado as cita, e a citação continua verdadeira. As demais foram
renumeradas ou são novas; a [0002](./0002-fundacao-herdada-do-marketflix.md) diz o que veio e o que
ficou para trás.
