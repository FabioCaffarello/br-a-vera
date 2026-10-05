# Armadilhas — o que já custou caro

> **O que este documento é.** A lista do que já custou caro, cada item com o defeito, o sintoma pelo
> qual ele aparece e o que o fechou. Uma armadilha não envelhece quando o estado muda, e por isso não
> mora no [ESTADO](./ESTADO.md), que se reescreve a cada PR.
>
> ```
> ESTADO.md      o retrato de hoje              reescrito a cada PR
> DIARIO.md      como se chegou até aqui        append-only
> ARMADILHAS.md  o que já custou caro           cresce, e cada item fica até deixar de ser possível
> ```
>
> ⛔ **Item não sai daqui porque foi consertado.** Sai quando o caminho que o produziu deixar de
> existir — e aí sai com a razão escrita.
>
> **Quase todas vieram do marketflix**, e ficaram porque são da fundação, não do domínio: a próxima da
> mesma família aparece igual aqui.

---

## 1. Identidade por referência não sobrevive ao bundler

O bundler do Next duplica módulos, e comparação por referência não sobrevive a isso. As três estão
corrigidas no código herdado; ficam registradas porque a quarta aparece igual.

1. **Token de DI por referência.** Sintoma: `No provider registered for X`, seguido da lista de
   registrados *com X dentro*. Fechado com tokens internados por descrição num registro global
   (`packages/composition/src/container/token.ts`).
2. **`instanceof` no mapeamento de erro.** Sintoma: um 404 legítimo saindo como 500. Fechado com uma
   marca `Symbol.for` lida por `Symbol.hasInstance` (`shared/domain/errors/domain-error-brand.ts`).
   ⚠️ `hasInstance` é **herdado** — marcar só a base colapsa subclasses irmãs; a marca carrega a
   cadeia.
3. **Identidade derivada do nome da classe.** O mediador de eventos publicava por
   `constructor.name`, e o build de produção do Next renomeia classes. Um assinante funcionava em
   `vitest`, em `tsx` e em `next dev` — e **nunca** disparava em produção. Fechado com `event_name`
   literal em cada evento.

⟹ **A régua:** qualquer identidade que precise sobreviver entre módulos — token, erro, evento,
tipo de mensagem — é um literal ou um `Symbol.for`, nunca uma referência nem um nome de classe.

## 2. Exclusão sem âncora tira código do grafo sem mudar de cor

4. **`.gitignore` sem âncora engole código-fonte.** `coverage/` casava num diretório de domínio
   chamado `coverage/`, e quatro arquivos ficaram fora do git por PRs a fio — `git add -A` os pulava
   em silêncio, e um clone limpo não compilava. Ao criar diretório de domínio, confira
   `git check-ignore -v <caminho>`.
5. **A mesma forma no gate de arquitetura.** `/migrations/` casava em qualquer profundidade: um
   `src/<ctx>/infra/db/migrations/` saía inteiro do `arch:check`, com **todas** as regras junto.
   O `arch:test` hoje recusa exclusão não ancorada que não tenha razão declarada.

## 3. O dado atravessa e chega à conclusão

6. **Procedência gravada e nunca lida.** A desserialização de `Measurement` descartava
   `provenance.inputs`, e `Provenance.of` recusa `CALCULATED` sem insumo — toda medida calculada
   explodia ao ser relida. Nada relia um resultado antes da tela. ⟹ Todo `toJSON` precisa de um
   round-trip testado.
7. **Valor impossível atravessa e chega à conclusão.** Um fato com procedência completa, que passa
   por toda checagem, pode ser absurdo (uma vacância de 1121% no projeto de origem). Procedência diz
   de onde veio, não que está certo. ⟹ Faixa válida é decisão do catálogo, por fato — e um fato sem
   teto conceitual não tem correção óbvia.
8. **Cadência não se infere.** Uma série mensal tratada como anual dá conclusão errada com dado
   certo. A cadência é fato da fonte, declarado no catálogo.

## 4. O teste do arquivo passa; o teste do caminho não existe

9. **Round-trip com o campo sempre nulo não prova persistência.** Um campo era aceito, validado,
   aplicado e lido de volta — e o `insert` nunca o gravava. O int-spec do repositório usava o valor
   neutro (`null`) nas duas pontas. ⟹ Um round-trip que só exercita o valor neutro do campo não é
   round-trip. E as duas formas de escrever `insert` não correm o mesmo risco: `{ ...row }` é imune
   por construção; listar campo a campo é onde o defeito cabe.
10. **Contar arquivos sem spec não mede cobertura.** Dois arquivos sem spec próprio podem estar um
    coberto pelo caminho de outro teste e o outro não. ⟹ A pergunta é se a **travessia** está
    exercitada, não se o arquivo tem gêmeo `.spec.ts`.

## 5. Texto que foi verdade e virou instrução errada

11. **Comentário que promete o passado.** *"O agregado entra no PR X"*, escrito quando era verdade e
    lido depois que o PR X entregou: quem lê conclui que não há o que fazer. No projeto de origem
    isso apareceu seis vezes, e numa delas o texto vazou para uma mensagem que o CLI imprimia. Fechado
    pelo `forward-references.spec.ts`, que lê o `✅` do roadmap.
12. **Uma ref local desatualizada mede outro repositório.** Uma decisão afirmou que um fast-forward
    era limpo, medindo contra uma `main` local que nunca tinha sido atualizada. ⟹ Ao afirmar qualquer
    coisa sobre uma branch que você não trabalha, meça a ref remota, e prefira
    `git merge-base --is-ancestor A B`, que responde a pergunta que interessa.

---

## Três hábitos que a fundação cobrou caro

1. **Integre só o que já foi empurrado.** Commits ficaram órfãos porque a integração aconteceu antes
   do push. Hoje não há remoto; quando houver, confira com `git merge-base --is-ancestor`.
2. **Verifique contra o banco real, não só contra fixtures.** Defeitos que nenhuma fixture pegava
   apareceram na primeira execução sobre dado real — várias vezes. Fixture prova o caso que alguém
   imaginou; o dado real traz o que ninguém imaginou.
3. **Quando um teste antigo cair, decida se a premissa dele mudou.** Às vezes a resposta certa é
   reescrever o teste **com a razão** — não ajustar o código para o teste voltar a passar. Os gates
   recalibrados na Fase 0 (ver o [DIARIO](./DIARIO.md)) são exemplos: a premissa "o banco tem mais de
   10 tabelas" mudou; a guarda contra vacuidade, não.
