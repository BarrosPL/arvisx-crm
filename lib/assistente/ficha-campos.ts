/**
 * Os campos da FICHA DO NEGÓCIO (migration 9861), sem nada de servidor: a tela
 * IA › Vix importa daqui. A lógica (ler, gravar, prompt) mora em `./ficha.ts`.
 */
/** O teto de cada campo, igual ao CHECK da migration 9861. */
export const TAMANHO_MAXIMO_DO_CAMPO = 1500;

/** Os campos, na ordem em que a tela e o cartão mostram, com o rótulo que a pessoa lê. */
export const CAMPOS_DA_FICHA = [
  { campo: "o_que_vende", rotulo: "O que a empresa vende" },
  { campo: "para_quem", rotulo: "Para quem vende" },
  { campo: "precos", rotulo: "Preços" },
  { campo: "horarios", rotulo: "Horários de atendimento" },
  { campo: "tom", rotulo: "Tom de voz" },
  { campo: "pode_prometer", rotulo: "O que pode prometer" },
  { campo: "nao_pode_prometer", rotulo: "O que nunca pode prometer" },
  { campo: "quando_chamar_humano", rotulo: "Quando chamar uma pessoa" },
  { campo: "observacoes", rotulo: "Observações" },
] as const;

export type CampoDaFicha = (typeof CAMPOS_DA_FICHA)[number]["campo"];
export const NOMES_DOS_CAMPOS = CAMPOS_DA_FICHA.map((c) => c.campo) as unknown as readonly [CampoDaFicha, ...CampoDaFicha[]];

/**
 * O rótulo de cada campo como TABELA de literais, para a tela traduzir com
 * `t(ROTULO_DO_CAMPO_DA_FICHA[campo])`: a cerca de i18n resolve a tabela e
 * cobra o espanhol de cada valor (um `t(rotulo)` solto lê como dado do operador).
 * Os textos são os mesmos de `CAMPOS_DA_FICHA`.
 */
export const ROTULO_DO_CAMPO_DA_FICHA: Record<CampoDaFicha, string> = {
  o_que_vende: "O que a empresa vende",
  para_quem: "Para quem vende",
  precos: "Preços",
  horarios: "Horários de atendimento",
  tom: "Tom de voz",
  pode_prometer: "O que pode prometer",
  nao_pode_prometer: "O que nunca pode prometer",
  quando_chamar_humano: "Quando chamar uma pessoa",
  observacoes: "Observações",
};

export type Ficha = Record<CampoDaFicha, string>;

export interface FichaGravada extends Ficha {
  atualizada_em: string | null;
}
