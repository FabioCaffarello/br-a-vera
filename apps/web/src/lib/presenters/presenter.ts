/**
 * Contrato de apresentação: modelo do domínio → dado que a tela consome.
 *
 * Existe para que a fronteira seja explícita. Server Component renderiza o que
 * o presenter devolveu, nunca o agregado: um `Money` tem `Decimal` dentro e não
 * atravessa a serialização do RSC, e `toJSON()` do agregado é formato de
 * persistência, não de tela.
 *
 * A regra que todo presenter precisa respeitar: valor numérico chega à tela com
 * a procedência junto. Um presenter que devolve
 * `number` cru já perdeu o `Provenance` — devolva o `Measurement` apresentado,
 * com origem e tipo.
 */
export interface Presenter<Model, View> {
  present(model: Model): View;
}

export function presentAll<Model, View>(
  presenter: Presenter<Model, View>,
  models: readonly Model[],
): View[] {
  return models.map((model) => presenter.present(model));
}
