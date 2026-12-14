/**
 * A DECISÃO do modelo sobre um comentário — formato fechado (seção 5.4 da spec
 * `docs/arvisx/specs/agente-de-comentarios.md`) e a filtragem pelo código.
 *
 * O modelo devolve um JSON; o Zod estrito aceita ou recusa. Fora do formato
 * (campo a mais, classe inventada, ação fora da lista, texto longo demais) a
 * decisão vira `passar_para_equipe` com `veto: 'formato_invalido'`: o modelo
 * nunca ganha uma segunda chance de dizer outra coisa.
 *
 * Depois do formato, o CÓDIGO tira das ações o que o agente não tem ligado e o
 * que a classe não permite (tabela da seção 5.4). Uma injeção que convença o
 * modelo a pedir "ocultar" num agente com o interruptor desligado morre aqui,
 * sem depender de o modelo obedecer (seção 7.1, camada 2).
 *
 * Puro: sem banco e sem rede.
 */
import { z } from "zod";

import { extrairObjetoJsonDoTexto } from "@/lib/agent-engine/texto/extrair-json-do-texto";

import {
  ACOES_DO_AGENTE_DE_COMENTARIOS,
  CLASSES_DE_COMENTARIO,
  INTERRUPTOR_DA_ACAO,
  type AcaoDoAgenteDeComentarios,
  type ClasseDeComentario,
} from "../vocabulario";

/**
 * Teto prático de uma resposta escrita pelo agente (seção 5.5, guardrail 5).
 * A Meta não documenta limite; o CRM não corta. Acima disso o formato recusa.
 */
export const TETO_DO_TEXTO = 1_000;
/** O motivo é para a fila e o traço; não precisa de mais. */
export const TETO_DO_MOTIVO = 300;

export const decisaoDoModeloSchema = z
  .object({
    classe: z.enum(CLASSES_DE_COMENTARIO),
    acoes: z.array(z.enum(ACOES_DO_AGENTE_DE_COMENTARIOS)).max(ACOES_DO_AGENTE_DE_COMENTARIOS.length),
    texto_publico: z.string().max(TETO_DO_TEXTO).nullable().optional(),
    texto_privado: z.string().max(TETO_DO_TEXTO).nullable().optional(),
    motivo: z.string().max(TETO_DO_MOTIVO),
  })
  .strict();
export type DecisaoDoModelo = z.infer<typeof decisaoDoModeloSchema>;

/** Os interruptores do agente (`agentes_de_comentarios`), como o código os lê. */
export interface InterruptoresDoAgente {
  responder_publico: boolean;
  chamar_no_privado: boolean;
  criar_lead: boolean;
  ocultar_ofensivo: boolean;
  passar_para_equipe: boolean;
}

/** O que sai da etapa de decisão, já filtrado. É o que a etapa de guardrails lê. */
export interface DecisaoFiltrada {
  classe: ClasseDeComentario;
  acoes: AcaoDoAgenteDeComentarios[];
  texto_publico: string | null;
  texto_privado: string | null;
  motivo: string;
  /** O que o código tirou, e por quê — vai para o traço do turno. */
  removidas: Array<{ acao: AcaoDoAgenteDeComentarios; porque: string }>;
  veto: string | null;
}

export type LeituraDaDecisao =
  | { ok: true; decisao: DecisaoDoModelo }
  | { ok: false; motivo: "formato_invalido" };

/** Lê o texto do modelo. Prosa em volta ou cerca de código são tolerados; o resto, não. */
export function lerDecisaoDoModelo(texto: string): LeituraDaDecisao {
  const bruto = extrairObjetoJsonDoTexto(texto);
  if (bruto === null) return { ok: false, motivo: "formato_invalido" };
  const lido = decisaoDoModeloSchema.safeParse(bruto);
  return lido.success ? { ok: true, decisao: lido.data } : { ok: false, motivo: "formato_invalido" };
}

function textoOuNulo(t: string | null | undefined): string | null {
  if (t == null) return null;
  const limpo = t.trim();
  return limpo === "" ? null : limpo;
}

/** A ação está ligada no agente? `sem_acao` sempre está. */
export function acaoLigada(acao: AcaoDoAgenteDeComentarios, agente: InterruptoresDoAgente): boolean {
  const coluna = INTERRUPTOR_DA_ACAO[acao];
  return coluna === null ? true : agente[coluna];
}

/** O que a classe permite (tabela da seção 5.4). O prompt orienta; isto decide. */
const PERMITIDAS_POR_CLASSE: Record<ClasseDeComentario, readonly AcaoDoAgenteDeComentarios[]> = {
  duvida: ["responder_publico", "chamar_no_privado", "passar_para_equipe", "sem_acao"],
  interesse: ["responder_publico", "chamar_no_privado", "criar_lead", "passar_para_equipe", "sem_acao"],
  elogio: ["responder_publico", "sem_acao"],
  // Nunca resposta pública: reclamação e assunto delicado são da equipe (seção 7.4).
  reclamacao: ["passar_para_equipe", "sem_acao"],
  delicado: ["passar_para_equipe", "sem_acao"],
  ofensivo: ["ocultar", "passar_para_equipe", "sem_acao"],
  spam: ["ocultar", "passar_para_equipe", "sem_acao"],
  marcacao: ["sem_acao"],
  outro: ["sem_acao", "passar_para_equipe"],
};

/** A decisão que vai para a equipe, de qualquer etapa que a derrube. */
export function paraAEquipe(
  base: Pick<DecisaoFiltrada, "classe" | "motivo"> & Partial<Pick<DecisaoFiltrada, "removidas">>,
  agente: InterruptoresDoAgente,
  veto: string | null,
): DecisaoFiltrada {
  return {
    classe: base.classe,
    acoes: agente.passar_para_equipe ? ["passar_para_equipe"] : ["sem_acao"],
    texto_publico: null,
    texto_privado: null,
    motivo: base.motivo,
    removidas: base.removidas ?? [],
    veto,
  };
}

/** A decisão do formato inválido: a equipe decide, o motivo não cita o que o modelo disse. */
export function decisaoDeFormatoInvalido(agente: InterruptoresDoAgente): DecisaoFiltrada {
  return paraAEquipe(
    { classe: "outro", motivo: "a resposta do modelo veio fora do formato; a equipe decide" },
    agente,
    "formato_invalido",
  );
}

/**
 * Tira o que não pode, na ordem: interruptor, classe, ação sem texto, e o
 * contato só com finalidade (LGPD, seção 7.2: `criar_lead` só em `interesse`).
 * Reclamação ou delicado que fica sem ação útil vai para a equipe.
 */
export function filtrarDecisao(d: DecisaoDoModelo, agente: InterruptoresDoAgente): DecisaoFiltrada {
  const removidas: DecisaoFiltrada["removidas"] = [];
  const texto_publico = textoOuNulo(d.texto_publico);
  const texto_privado = textoOuNulo(d.texto_privado);
  const permitidas = PERMITIDAS_POR_CLASSE[d.classe];

  const vistas = new Set<AcaoDoAgenteDeComentarios>();
  const acoes: AcaoDoAgenteDeComentarios[] = [];
  for (const acao of d.acoes) {
    if (vistas.has(acao)) continue;
    vistas.add(acao);
    if (!acaoLigada(acao, agente)) {
      removidas.push({ acao, porque: "interruptor_desligado" });
    } else if (!permitidas.includes(acao)) {
      removidas.push({ acao, porque: `classe_${d.classe}` });
    } else if (acao === "responder_publico" && texto_publico === null) {
      removidas.push({ acao, porque: "sem_texto" });
    } else if (acao === "chamar_no_privado" && texto_privado === null) {
      removidas.push({ acao, porque: "sem_texto" });
    } else {
      acoes.push(acao);
    }
  }

  // `sem_acao` junto de outra ação não diz nada.
  const uteis = acoes.filter((a) => a !== "sem_acao");
  let finais: AcaoDoAgenteDeComentarios[] = uteis.length > 0 ? uteis : ["sem_acao"];

  // Reclamação e delicado sem passagem para a equipe: a equipe precisa saber.
  if ((d.classe === "reclamacao" || d.classe === "delicado") && !finais.includes("passar_para_equipe")) {
    finais = agente.passar_para_equipe ? ["passar_para_equipe"] : ["sem_acao"];
  }

  return {
    classe: d.classe,
    acoes: finais,
    texto_publico: finais.includes("responder_publico") ? texto_publico : null,
    texto_privado: finais.includes("chamar_no_privado") ? texto_privado : null,
    motivo: d.motivo.trim(),
    removidas,
    veto: null,
  };
}
