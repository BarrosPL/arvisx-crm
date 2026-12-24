/**
 * A paleta dos painéis — definida UMA vez, aqui, e lida dos tokens de
 * `app/globals.css` (`--color-grafico-*`), que mudam sozinhos com o tema.
 *
 * Validada com o validador da skill dataviz nos dois temas (claro contra
 * `#ffffff`, escuro contra `#1a1b1e`): faixa de luminosidade, croma, separação
 * entre vizinhas para daltonismo (ΔE ≥ 20) e piso de visão normal passam. No
 * claro a série 5 (âmbar) fica abaixo de 3:1 contra o fundo — por isso todo
 * gráfico do kit leva legenda com valor ou a tabela equivalente.
 *
 * Regra de uso (não negociável): a cor segue a ENTIDADE, nunca a posição. Um
 * filtro que tira uma série não pode repintar as outras — guarde o índice da
 * entidade e passe `corDaSerie(indiceDaEntidade)`. A 6ª série em diante não
 * ganha cor inventada: vira "Outros" (`COR_ANTERIOR`).
 */

export const CORES_DAS_SERIES = [
  "var(--color-grafico-1)",
  "var(--color-grafico-2)",
  "var(--color-grafico-3)",
  "var(--color-grafico-4)",
  "var(--color-grafico-5)",
] as const;

/** Cor recessiva: período anterior, "Outros", perdidos, referência. */
export const COR_ANTERIOR = "var(--color-grafico-anterior)";

/** O fio horizontal da grade dos gráficos. */
export const COR_DA_GRADE = "var(--color-grafico-grade)";

/** Rampa ordinal (um matiz, do leve ao forte): etapas de funil. */
export const CORES_ORDINAIS = [
  "var(--color-grafico-ordinal-1)",
  "var(--color-grafico-ordinal-2)",
  "var(--color-grafico-ordinal-3)",
  "var(--color-grafico-ordinal-4)",
  "var(--color-grafico-ordinal-5)",
] as const;

/** Cor da série na ordem fixa; da 6ª em diante, a cor de "Outros". */
export function corDaSerie(indice: number): string {
  return CORES_DAS_SERIES[indice] ?? COR_ANTERIOR;
}
