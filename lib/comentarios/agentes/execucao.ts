/**
 * A EXECUÇÃO DE UMA DECISÃO DO AGENTE DE COMENTÁRIOS — a mesma para a pessoa
 * que aprova na fila (PR 5, `aprovacao.ts`) e para o agente em "Responder
 * sozinho" (PR 6, `responderSozinho` em `aprovacao.ts`).
 *
 * Cada ação passa pela função de `lib/comentarios/acoes.ts` (a mesma da tela,
 * da API e do MCP), na ordem da seção 5.6 (`ordenarAcoes`), e para na primeira
 * falha (`executarEmOrdem`): se a privada falhar, a pública "te chamei no
 * direct" não sai. O modo da conexão continua mandando: em "Registrando" a
 * resposta é simulada e nada sai.
 *
 * A franquia (P15) é carimbada AQUI, no único ponto em que a resposta sai:
 * `contaNaFranquia` (`motor/franquia.ts`) com as ações que DE FATO saíram, e o
 * carimbo vai para `decisoes_de_comentario.conta_na_franquia_em` (migration
 * 9845), que `fn_ia_do_plano` soma às conversas do ciclo.
 */
import type { SupabaseClient } from "@supabase/supabase-js";

import { ApiError } from "@/lib/api/types";
import {
  criarContatoDoComentario,
  ignorarComentario,
  ocultarComentario,
  passarParaAEquipe,
  responderEmPrivado,
  responderEmPublico,
  type QuemAge,
} from "@/lib/comentarios/acoes";
import { logger } from "@/lib/logger";

import { executarEmOrdem, ordenarAcoes, type ResultadoDaAcao } from "./fila";
import { contaNaFranquia } from "./motor/franquia";
import type { AcaoDoAgenteDeComentarios } from "./vocabulario";

/** O que vai ser executado: as ações escolhidas e só os textos delas. */
export interface EscolhaParaExecutar {
  acoes: readonly AcaoDoAgenteDeComentarios[];
  texto_publico: string | null;
  texto_privado: string | null;
  /** O motivo do agente: vai para "passar para a equipe" e para `sem_acao`. */
  motivo: string | null;
  /** O funil e a etapa do agente, para `criar_lead` (conferidos antes por quem chama). */
  pipeline_id: string | null;
  stage_id: string | null;
}

/**
 * A recusa de negócio de `acoes.ts` vira o `code` e a frase da ação; erro que
 * não é recusa vira `internal_error` com log (a ação seguinte não roda).
 */
export function lerRecusa(erro: unknown): { code: string; mensagem: string } {
  if (erro instanceof ApiError) return { code: erro.code, mensagem: erro.message };
  logger.error("[comentarios] erro inesperado ao executar a decisão do agente de comentários", {
    error: erro instanceof Error ? erro.message : String(erro),
  });
  return { code: "internal_error", mensagem: "Erro inesperado ao executar esta ação." };
}

/** Executa as ações da decisão, na ordem da seção 5.6, parando na primeira falha. */
export async function executarAcoes(
  db: SupabaseClient,
  org: string,
  comentarioId: string,
  escolha: EscolhaParaExecutar,
  quem: QuemAge,
): Promise<ResultadoDaAcao[]> {
  if (escolha.acoes.length === 1 && escolha.acoes[0] === "sem_acao") {
    try {
      await ignorarComentario(db, org, comentarioId, { motivo: escolha.motivo ?? undefined }, quem);
      return [{ acao: "sem_acao", ok: true }];
    } catch (erro) {
      const { code, mensagem } = lerRecusa(erro);
      return [{ acao: "sem_acao", ok: false, code, mensagem }];
    }
  }
  return executarEmOrdem(
    ordenarAcoes(escolha.acoes),
    async (acao) => {
      switch (acao) {
        case "ocultar":
          return { simulada: (await ocultarComentario(db, org, comentarioId, quem)).simulada };
        case "passar_para_equipe":
          await passarParaAEquipe(db, org, comentarioId, { motivo: escolha.motivo }, quem);
          return {};
        case "criar_lead":
          await criarContatoDoComentario(
            db,
            org,
            comentarioId,
            { pipeline_id: escolha.pipeline_id!, ...(escolha.stage_id ? { stage_id: escolha.stage_id } : {}) },
            quem,
          );
          return {};
        case "chamar_no_privado":
          return {
            simulada: (
              await responderEmPrivado(db, org, comentarioId, { text: escolha.texto_privado!, criar_contato: true }, quem)
            ).simulada,
          };
        case "responder_publico":
          return { simulada: (await responderEmPublico(db, org, comentarioId, { text: escolha.texto_publico! }, quem)).simulada };
      }
    },
    lerRecusa,
  );
}

/** As ações que SAÍRAM de verdade: ok e não simuladas. */
export function acoesQueSairam(resultados: readonly ResultadoDaAcao[]): AcaoDoAgenteDeComentarios[] {
  return resultados.filter((r) => r.ok && r.simulada !== true).map((r) => r.acao);
}

/**
 * Carimba a decisão na franquia quando uma resposta saiu de verdade (P15). Uma
 * vez só (`is null`). Falha de gravação não desfaz nada: a resposta já saiu, e
 * o que se perde é uma conversa na conta do plano — fica no log.
 */
export async function carimbarFranquia(
  db: SupabaseClient,
  org: string,
  decisaoId: string,
  resultados: readonly ResultadoDaAcao[],
): Promise<boolean> {
  if (!contaNaFranquia(acoesQueSairam(resultados), false)) return false;
  const { error } = await db
    .from("decisoes_de_comentario")
    .update({ conta_na_franquia_em: new Date().toISOString() })
    .eq("organization_id", org)
    .eq("id", decisaoId)
    .is("conta_na_franquia_em", null);
  if (error) {
    logger.error("[comentarios] a resposta saiu, mas a franquia não foi carimbada", {
      organization_id: org,
      decisao_id: decisaoId,
      error: error.message,
    });
    return false;
  }
  return true;
}
