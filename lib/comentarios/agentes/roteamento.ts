/**
 * Qual agente de comentários atende um comentário — a regra pura.
 *
 * Decisão do dono (12/12/2026, P4): VÁRIOS agentes por conta conectada (por
 * campanha, por post). O banco guarda as regras (`agentes_de_comentarios_canais`,
 * migration 9841); esta função decide, sem rede e sem banco, para o motor (PR 3),
 * o botão "Testar" (PR 4) e o Traço do turno mostrarem a mesma resposta.
 *
 * A regra, na ordem:
 *
 *   1. Só valem as regras DA CONEXÃO que recebeu o comentário.
 *   2. Regra cujo agente não está no ar (não publicado, pausado ou arquivado)
 *      não existe para o roteamento: o comentário segue para a próxima.
 *   3. Regra cujo agente não atende ESTE tipo de comentário também é pulada:
 *      resposta a outro comentário com `responder_respostas` desligado (P8), ou
 *      comentário de anúncio com `tambem_em_anuncios` desligado (P17).
 *   4. As regras com FILTRO são lidas por `prioridade` (menor primeiro); no
 *      empate, a mais antiga (`created_at`) e depois o `id` — a ordem nunca
 *      depende da ordem em que o banco devolveu as linhas.
 *      Uma regra CASA quando:
 *        - "onde": sem filtro de publicação nem de anúncio, OU o `media_id` do
 *          comentário está em `filtro_publicacoes`, OU o `ad_id` está em
 *          `filtro_anuncios` (publicação e anúncio são o mesmo eixo: "esta
 *          campanha");
 *        - E "o quê": sem filtro de palavra, OU alguma palavra/expressão de
 *          `filtro_palavras` aparece no texto como palavra inteira, sem
 *          diferença de maiúscula nem de acento.
 *      A primeira que casa atende.
 *   5. Nenhuma casou: atende a regra PADRÃO da conexão (no máximo uma), se ela
 *      passou pelos passos 2 e 3.
 *   6. Senão, nenhum agente: o comentário fica para a equipe na tela, como hoje.
 */
import {
  PRIORIDADE_MAXIMA,
  PRIORIDADE_MINIMA,
} from "@/lib/comentarios/agentes/vocabulario";

/** O que o roteamento precisa saber do agente da regra. */
export interface AgenteDaRegra {
  /** Publicado, não pausado e não arquivado (`agenteAtende` de `lib/ai/agents/no-ar.ts`). */
  no_ar: boolean;
  responder_respostas: boolean;
  tambem_em_anuncios: boolean;
}

/** Uma linha de `agentes_de_comentarios_canais`, com o agente resolvido. */
export interface RegraDeRoteamento {
  id: string;
  agent_id: string;
  channel_session_id: string;
  padrao: boolean;
  prioridade: number;
  filtro_publicacoes: readonly string[];
  filtro_anuncios: readonly string[];
  filtro_palavras: readonly string[];
  /** ISO-8601; desempate da prioridade. */
  created_at: string;
  agente: AgenteDaRegra;
}

/** O que o roteamento precisa saber do comentário (`social_comments`). */
export interface ComentarioParaRotear {
  channel_session_id: string;
  media_id: string | null;
  ad_id: string | null;
  parent_comment_id: string | null;
  text: string | null;
}

/** Por que uma regra foi deixada de lado — vai para o Traço do turno. */
export type MotivoDoDescarte =
  | "outra_conexao"
  | "agente_fora_do_ar"
  | "nao_responde_respostas"
  | "nao_atende_anuncios"
  | "filtro_nao_casou";

export interface RegraDescartada {
  regra_id: string;
  agent_id: string;
  motivo: MotivoDoDescarte;
}

export type ResultadoDoRoteamento =
  | {
      atende: true;
      agent_id: string;
      regra_id: string;
      por: "filtro" | "padrao";
      descartadas: RegraDescartada[];
    }
  | {
      atende: false;
      motivo: "sem_regra_na_conexao" | "nenhuma_regra_atende";
      descartadas: RegraDescartada[];
    };

/**
 * Minúsculas, sem acento, só letras e números separados por um espaço, com um
 * espaço em cada ponta — para casar palavra INTEIRA com `includes`.
 */
export function normalizarParaBusca(texto: string): string {
  const limpo = texto
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();
  return limpo === "" ? "" : ` ${limpo} `;
}

/** Alguma das palavras/expressões aparece no texto, como palavra inteira. */
export function textoTemPalavra(texto: string | null, palavras: readonly string[]): boolean {
  if (!texto) return false;
  const alvo = normalizarParaBusca(texto);
  if (alvo === "") return false;
  return palavras.some((p) => {
    const agulha = normalizarParaBusca(p);
    return agulha !== "" && alvo.includes(agulha);
  });
}

function temFiltro(r: RegraDeRoteamento): boolean {
  return r.filtro_publicacoes.length + r.filtro_anuncios.length + r.filtro_palavras.length > 0;
}

/** A regra com filtro casa o comentário? (passo 4) */
export function regraCasa(r: RegraDeRoteamento, c: ComentarioParaRotear): boolean {
  if (!temFiltro(r)) return false;
  const temOnde = r.filtro_publicacoes.length > 0 || r.filtro_anuncios.length > 0;
  const casaOnde =
    !temOnde ||
    (c.media_id !== null && r.filtro_publicacoes.includes(c.media_id)) ||
    (c.ad_id !== null && r.filtro_anuncios.includes(c.ad_id));
  if (!casaOnde) return false;
  return r.filtro_palavras.length === 0 || textoTemPalavra(c.text, r.filtro_palavras);
}

/** O agente da regra atende este TIPO de comentário? (passos 2 e 3) */
function motivoDeInelegivel(r: RegraDeRoteamento, c: ComentarioParaRotear): MotivoDoDescarte | null {
  if (!r.agente.no_ar) return "agente_fora_do_ar";
  if (c.parent_comment_id && !r.agente.responder_respostas) return "nao_responde_respostas";
  if (c.ad_id && !r.agente.tambem_em_anuncios) return "nao_atende_anuncios";
  return null;
}

function prioridadeSegura(p: number): number {
  if (!Number.isFinite(p)) return PRIORIDADE_MAXIMA;
  return Math.min(PRIORIDADE_MAXIMA, Math.max(PRIORIDADE_MINIMA, Math.trunc(p)));
}

/** Ordem estável das regras com filtro: prioridade, depois a mais antiga, depois o id. */
export function ordenarRegras<T extends Pick<RegraDeRoteamento, "prioridade" | "created_at" | "id">>(
  regras: readonly T[],
): T[] {
  return [...regras].sort((a, b) => {
    const pa = prioridadeSegura(a.prioridade);
    const pb = prioridadeSegura(b.prioridade);
    if (pa !== pb) return pa - pb;
    const ta = Date.parse(a.created_at);
    const tb = Date.parse(b.created_at);
    if (ta !== tb && Number.isFinite(ta) && Number.isFinite(tb)) return ta - tb;
    return a.id < b.id ? -1 : a.id > b.id ? 1 : 0;
  });
}

/** Qual agente atende o comentário. Pura: mesmas entradas, mesma resposta. */
export function rotearComentario(
  comentario: ComentarioParaRotear,
  regras: readonly RegraDeRoteamento[],
): ResultadoDoRoteamento {
  const descartadas: RegraDescartada[] = [];
  const daConexao: RegraDeRoteamento[] = [];
  for (const r of regras) {
    if (r.channel_session_id !== comentario.channel_session_id) {
      descartadas.push({ regra_id: r.id, agent_id: r.agent_id, motivo: "outra_conexao" });
    } else {
      daConexao.push(r);
    }
  }
  if (daConexao.length === 0) {
    return { atende: false, motivo: "sem_regra_na_conexao", descartadas };
  }

  // Padrão é a regra sem filtro (o CHECK da 9841 amarra as duas coisas); se um
  // dia chegarem duas, a ordem estável escolhe a mesma sempre.
  const padroes = ordenarRegras(daConexao.filter((r) => r.padrao || !temFiltro(r)));
  const comFiltro = ordenarRegras(daConexao.filter((r) => !r.padrao && temFiltro(r)));

  for (const r of comFiltro) {
    const inelegivel = motivoDeInelegivel(r, comentario);
    if (inelegivel) {
      descartadas.push({ regra_id: r.id, agent_id: r.agent_id, motivo: inelegivel });
      continue;
    }
    if (!regraCasa(r, comentario)) {
      descartadas.push({ regra_id: r.id, agent_id: r.agent_id, motivo: "filtro_nao_casou" });
      continue;
    }
    return { atende: true, agent_id: r.agent_id, regra_id: r.id, por: "filtro", descartadas };
  }

  for (const r of padroes) {
    const inelegivel = motivoDeInelegivel(r, comentario);
    if (inelegivel) {
      descartadas.push({ regra_id: r.id, agent_id: r.agent_id, motivo: inelegivel });
      continue;
    }
    return { atende: true, agent_id: r.agent_id, regra_id: r.id, por: "padrao", descartadas };
  }

  return { atende: false, motivo: "nenhuma_regra_atende", descartadas };
}
