/**
 * Agentes de IA de comentários — o vocabulário fechado (migration 9841).
 *
 * Cada tupla é o par TypeScript de um CHECK do banco, e o invariante
 * `tests/invariants/vocabulario-banco-x-typescript.test.ts` compara os dois
 * lados lendo ESTE arquivo: um valor novo entra aqui e na migration no mesmo
 * commit. Spec: `docs/arvisx/specs/agente-de-comentarios.md`.
 */

/** `ai_agents.channel` do agente de comentários. */
export const CANAL_DO_AGENTE_DE_COMENTARIOS = "comments" as const;

/**
 * `social_comments.rede` e `publicacoes_sociais.rede`. Só as duas redes da Meta:
 * o TikTok saiu desta entrega por decisão do dono (12/12/2026).
 */
export const REDES_DE_COMENTARIO = ["instagram", "facebook"] as const;
export type RedeDeComentario = (typeof REDES_DE_COMENTARIO)[number];

/** `agentes_de_comentarios.autonomia`. Todo agente nasce em `sugerir`. */
export const AUTONOMIAS_DO_AGENTE = ["sugerir", "sozinho"] as const;
export type AutonomiaDoAgente = (typeof AUTONOMIAS_DO_AGENTE)[number];

/**
 * `decisoes_de_comentario.acoes` (CHECK `acoes <@ array[...]`). `sem_acao` é
 * sempre permitida; as outras cinco têm interruptor no agente
 * (`INTERRUPTOR_DA_ACAO`).
 */
export const ACOES_DO_AGENTE_DE_COMENTARIOS = [
  "responder_publico",
  "chamar_no_privado",
  "criar_lead",
  "ocultar",
  "passar_para_equipe",
  "sem_acao",
] as const;
export type AcaoDoAgenteDeComentarios = (typeof ACOES_DO_AGENTE_DE_COMENTARIOS)[number];

/** A coluna de `agentes_de_comentarios` que liga cada ação. `null` = sempre permitida. */
export const INTERRUPTOR_DA_ACAO = {
  responder_publico: "responder_publico",
  chamar_no_privado: "chamar_no_privado",
  criar_lead: "criar_lead",
  ocultar: "ocultar_ofensivo",
  passar_para_equipe: "passar_para_equipe",
  sem_acao: null,
} as const satisfies Record<AcaoDoAgenteDeComentarios, string | null>;

/** `decisoes_de_comentario.classe`. */
export const CLASSES_DE_COMENTARIO = [
  "duvida",
  "interesse",
  "elogio",
  "reclamacao",
  "delicado",
  "ofensivo",
  "spam",
  "marcacao",
  "outro",
] as const;
export type ClasseDeComentario = (typeof CLASSES_DE_COMENTARIO)[number];

/** `decisoes_de_comentario.estado`. */
export const ESTADOS_DA_DECISAO = [
  "aguardando",
  "aprovada",
  "editada",
  "descartada",
  "executada",
  "falhou",
  "vencida",
  "invalidada",
] as const;
export type EstadoDaDecisao = (typeof ESTADOS_DA_DECISAO)[number];

/** `decisoes_de_comentario.decidida_por`. */
export const QUEM_DECIDIU = ["agente", "pessoa"] as const;
export type QuemDecidiu = (typeof QUEM_DECIDIU)[number];

/** Tetos das regras de roteamento (os mesmos do CHECK da 9841). */
export const TETO_DE_ITENS_POR_FILTRO = 50;
export const PRIORIDADE_MINIMA = 1;
export const PRIORIDADE_MAXIMA = 1000;
export const PRIORIDADE_PADRAO = 100;

/** Teto por hora do agente (CHECK `teto_por_hora between 1 and 200`). */
export const TETO_POR_HORA_MINIMO = 1;
export const TETO_POR_HORA_MAXIMO = 200;
export const TETO_POR_HORA_PADRAO = 30;
