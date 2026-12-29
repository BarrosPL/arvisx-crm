/**
 * Os campos da FICHA DO NEGÓCIO (migration 9861, mais seis na 9902), sem nada de
 * servidor: a tela IA › Vix e o renderizador da Equipe pronta importam daqui. A
 * lógica (ler, gravar, prompt) mora em `./ficha.ts`.
 */
/** O teto de cada campo, igual aos CHECKs das migrations 9861 e 9902. */
export const TAMANHO_MAXIMO_DO_CAMPO = 1500;

/** Os campos, na ordem em que a tela e o cartão mostram, com o rótulo que a pessoa lê. */
export const CAMPOS_DA_FICHA = [
  { campo: "o_que_vende", rotulo: "O que a empresa vende" },
  { campo: "servicos", rotulo: "Serviços ou produtos principais" },
  { campo: "para_quem", rotulo: "Para quem vende" },
  { campo: "onde_atende", rotulo: "Onde atende" },
  { campo: "horarios", rotulo: "Horários de atendimento" },
  { campo: "precos", rotulo: "Preços" },
  { campo: "como_vende", rotulo: "Como a venda acontece" },
  { campo: "canais_de_entrada", rotulo: "Por onde o cliente chega" },
  { campo: "politicas", rotulo: "Políticas (cancelamento, reembolso, documentos)" },
  { campo: "equipe", rotulo: "Quem da equipe atende o quê" },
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
  servicos: "Serviços ou produtos principais",
  para_quem: "Para quem vende",
  onde_atende: "Onde atende",
  horarios: "Horários de atendimento",
  precos: "Preços",
  como_vende: "Como a venda acontece",
  canais_de_entrada: "Por onde o cliente chega",
  politicas: "Políticas (cancelamento, reembolso, documentos)",
  equipe: "Quem da equipe atende o quê",
  tom: "Tom de voz",
  pode_prometer: "O que pode prometer",
  nao_pode_prometer: "O que nunca pode prometer",
  quando_chamar_humano: "Quando chamar uma pessoa",
  observacoes: "Observações",
};

/**
 * Os campos que a migration 9902 acrescentou (PR-B do "Vix implantador"): o que
 * a operação precisa e a ficha não tinha. Listados à parte só para o teste que
 * confere que a tela, o cartão e o banco andam juntos.
 */
export const CAMPOS_NOVOS_DA_9902 = ["servicos", "equipe", "onde_atende", "canais_de_entrada", "como_vende", "politicas"] as const;

/** Por onde a ficha mudou: o histórico guarda (CHECK da migration 9902). */
export const ORIGENS_DA_FICHA = ["tela", "vix", "modelo"] as const;
export type OrigemDaFicha = (typeof ORIGENS_DA_FICHA)[number];

/** Uma linha do histórico da ficha, como a tela mostra. */
export interface MudancaNoHistorico {
  id: string;
  campo: CampoDaFicha;
  antes: string;
  depois: string;
  origem: OrigemDaFicha;
  quando: string;
}

export type Ficha = Record<CampoDaFicha, string>;

export interface FichaGravada extends Ficha {
  atualizada_em: string | null;
}
