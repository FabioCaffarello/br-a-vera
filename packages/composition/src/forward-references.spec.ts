import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { describe, expect, it } from 'vitest';

/**
 * Nenhum comentário aponta para um PR que **já foi entregue**.
 *
 * ### O defeito que este teste fecha
 *
 * *"Isto entra no PR 0.4"* é verdade no dia em que se escreve e mentira no dia
 * em que o 0.4 entrega. Quem lê depois conclui que não há o que fazer — que a
 * capacidade ainda não existe — quando ela já existe e o que falta é uma ação
 * dele. No projeto de origem, esse comentário vencido apareceu meia dúzia de
 * vezes antes de virar gate.
 *
 * ### Como ele sabe o que já chegou
 *
 * **Do roadmap.** `docs/plan/10-roadmap.md` marca cada PR entregue com `✅`, e é
 * a mesma marca que o dono do repositório mantém ao fechar um PR. Uma referência
 * a um PR marcado é uma promessa que já venceu.
 *
 * ⚠️ **Isto não é preciosismo de comentário.** Uma referência dessas vira
 * mensagem de usuário com facilidade — basta ela ser copiada para um `detail`
 * que o CLI imprime. O que se fecha aqui é o caminho, e não o sintoma.
 */

const ROOT = fileURLToPath(new URL('../../..', import.meta.url));
const ROADMAP = join(ROOT, 'docs/plan/10-roadmap.md');

/**
 * `entra no PR 0.4`, `chega com o read model do PR 0.6`, `só ganha agregado no
 * PR 0.7`, …
 *
 * ⚠️ **A preposição não precisa estar colada no verbo.** O texto real põe um
 * sintagma no meio (*"entra **em `CHECKS`** no PR 0.4"*); exigir `entra no PR
 * N.M` deixaria passar quase todas as promessas de verdade.
 *
 * ⛔ **Verbo de origem fica de fora, e é decisão.** `vem do PR 0.3` e
 * `sai da calculadora do PR 0.2` dizem **de onde** algo veio — são afirmações
 * sobre o passado, e continuam verdadeiras para sempre. Incluí-los
 * transformaria toda referência histórica em erro, e um gate que reprova o
 * correto é abandonado em uma semana.
 *
 * ⚠️ **A vírgula fecha o alcance.** Sem ela, *"**nasce** aqui, e é ela que o
 * **PR 0.8**…"* seria lido como promessa — duas orações diferentes, uma
 * promessa que não existe.
 */
const FORWARD =
  /\b(?:entra|entram|chega|chegam|nasce|nascem|ganha|ganham|espera|aguarda)\b[^.;,\n]{0,60}?\bPR\s+(\d+\.\d+[a-z]?)/gi;

/**
 * O que parece promessa e não é.
 *
 * ⛔ `desde o PR N.M` é **data de nascimento**: *"o campo nasce `null`
 * **desde o PR 0.2**"* descreve o presente com a data em que ele começou. O
 * verbo é de chegada, mas a frase olha para trás.
 *
 * ⛔ `porque` liga duas orações — o verbo de chegada está numa, o `PR` na outra.
 */
const RETROSPECTIVO = /\bdesde\b|\bporque\b/i;

const SOURCE_ROOTS = ['packages/core/src', 'packages/composition/src', 'apps/cli/src', 'apps/web/src'];

describe('nenhuma referência aponta para um PR já entregue', () => {
  /**
   * Os PRs que o roadmap marca com `✅`.
   *
   * ⚠️ A marca é lida do documento e não de uma lista aqui: uma segunda lista
   * seria uma segunda verdade sobre o que já foi feito, e ela envelheceria em
   * silêncio — que é exatamente o defeito que este teste existe para pegar.
   */
  const roadmap = readFileSync(ROADMAP, 'utf8');

  const delivered = new Set(
    [...roadmap.matchAll(/(?:\||\bPR)\s*(\d+\.\d+[a-z]?)\s*(?:✅|\|\s*✅)/g)].map(
      (match) => match[1] as string,
    ),
  );

  /** Todo PR que o roadmap nomeia, entregue ou não: célula de tabela ou `PR N.M`. */
  const roadmapPrs = new Set(
    [...roadmap.matchAll(/(?:^\|\s*|\bPR\s+)(\d+\.\d+[a-z]?)\b/gm)].map((match) => match[1] as string),
  );

  /**
   * ⚠️ **A marca de entrega aparece em mais de uma forma, e o gate lê todas.**
   * Numa tabela, `| 0.1 | ✅ …` abre a **coluna seguinte** e `| 0.1 ✅ | …` fica
   * na mesma célula; em texto corrido, `PR 0.1 ✅`. No projeto de origem, ler só
   * uma delas deixou o gate cego para a maior parte do que já tinha chegado.
   *
   * ⛔ **Normalizar o roadmap para agradar a um regex seria pior:** é mexer no
   * registro por causa da ferramenta. Quem se adapta é o gate.
   *
   * Contra vacuidade, a exigência é sobre o **roadmap**, não sobre a contagem de
   * `✅`: um roadmap recém-nascido não tem entrega nenhuma, e isso é legítimo.
   * O que não é legítimo é o gate passar porque leu o arquivo errado ou um
   * arquivo vazio — então ele precisa existir e listar ao menos um PR.
   */
  it('o roadmap existe e lista PRs — senão este teste não prova nada', () => {
    expect(roadmapPrs.size).toBeGreaterThan(0);
  });

  it('nenhum arquivo de produção promete um PR que já chegou', () => {
    const stale: string[] = [];

    for (const root of SOURCE_ROOTS) {
      for (const file of walk(join(ROOT, root))) {
        /*
         * ⚠️ Testes ficam de fora, e é decisão: um spec **cita** o comentário
         * antigo para dizer que ele estava errado, e o teste que fixa a correção
         * seria pego por ele mesmo.
         */
        if (/\.(spec|int-spec|contract-spec|e2e-spec)\.tsx?$/.test(file)) continue;

        const content = readFileSync(file, 'utf8');

        for (const match of content.matchAll(FORWARD)) {
          const pr = match[1] as string;

          if (RETROSPECTIVO.test(match[0])) continue;

          if (delivered.has(pr)) {
            stale.push(`${file.slice(ROOT.length)} → "${match[0]}" (o ${pr} já foi entregue)`);
          }
        }
      }
    }

    expect(stale.sort()).toEqual([]);
  });
});

function* walk(directory: string): Generator<string> {
  for (const entry of readdirSync(directory)) {
    const path = join(directory, entry);

    if (statSync(path).isDirectory()) {
      yield* walk(path);
      continue;
    }

    if (/\.tsx?$/.test(entry)) yield path;
  }
}
