/**
 * O VIX PUBLICA UM AGENTE (onda 1, decisão do dono de 21/12/2026).
 *
 * É a ÚNICA ação do Vix cujo efeito chega ao cliente final: publicada, a
 * versão passa a responder clientes reais, sozinha, nos canais ligados a ela.
 * Por isso ela é a exceção declarada pelo nome em `../cliente-final.ts`, e só
 * vale com o cartão REFORÇADO (nível `sensivel`: a pessoa digita a palavra de
 * confirmação; `../confirmar.ts` confere). O cartão diz com todas as letras que
 * o agente vai atender clientes de verdade e mostra os canais.
 *
 * Publica a versão em RASCUNHO, a mesma que o botão Publicar da tela publica,
 * pelo MESMO código (`lib/ai/agents/publicar-pela-tela.ts`), com o cliente de
 * serviço que a rota usa e a organização da sessão em cada filtro. A leitura do
 * cartão é com o cliente da SESSÃO: agente que a pessoa não enxerga não vira
 * cartão. Só administrador, como na tela.
 */
import type { SupabaseClient } from "@supabase/supabase-js";
import { z } from "zod";

import { publicarVersaoDoAgente } from "@/lib/ai/agents/publicar-pela-tela";
import { escolherVersoesDaTela } from "@/lib/ai/agents/versoes-da-tela";
import { traduzir } from "@/lib/i18n/dicionario";
import { createAdminClient } from "@/lib/supabase/admin";

import { capacidade, type Capacidade, type ContextoDoAssistente } from "../tipos";

export const TESTE_DA_PUBLICACAO = "tests/unit/assistente-agente-publicar.test.ts";

interface DependenciasDaPublicacao {
  /** O cliente da publicação (o mesmo da rota da tela). */
  clienteDaPublicacao: () => SupabaseClient;
}
const dependenciasDeProducao: DependenciasDaPublicacao = { clienteDaPublicacao: () => createAdminClient() };
let dependencias: DependenciasDaPublicacao = dependenciasDeProducao;
/** Só os testes trocam as dependências. */
export function trocarDependenciasDaPublicacao(d: Partial<DependenciasDaPublicacao> | null): void {
  dependencias = d === null ? dependenciasDeProducao : { ...dependenciasDeProducao, ...d };
}

interface Canal {
  nome: string;
  conectado: boolean;
}

interface RascunhoParaPublicar {
  nome: string;
  versaoId: string;
  numero: number;
  jaPublicado: boolean;
  canal: Canal | null;
}

/** O rascunho que o botão Publicar da tela publicaria, e o canal ligado a ele. */
async function rascunhoParaPublicar(agenteId: string, ctx: ContextoDoAssistente): Promise<RascunhoParaPublicar> {
  const { data: agente } = await ctx.db
    .from("ai_agents")
    .select("id, name, published_version_id")
    .eq("organization_id", ctx.orgId)
    .eq("id", agenteId)
    .is("archived_at", null)
    .maybeSingle();
  if (!agente) throw new Error("agente_inexistente");
  const publicada = (agente as { published_version_id: string | null }).published_version_id;
  const { data: versoes, error } = await ctx.db
    .from("ai_agent_versions")
    .select("id, version_number, status, channel_session_id")
    .eq("organization_id", ctx.orgId)
    .eq("agent_id", agenteId);
  if (error) throw new Error("falha_ao_ler_as_versoes");
  const { draft } = escolherVersoesDaTela(
    (versoes ?? []) as { id: string; version_number: number; status: string; channel_session_id: string | null }[],
    publicada,
  );
  // Sem rascunho, o que está no ar já é a última versão: não há o que publicar.
  if (!draft) throw new Error("nada_para_publicar");

  let canal: Canal | null = null;
  if (draft.channel_session_id) {
    const { data: sessao } = await ctx.db
      .from("channel_sessions")
      .select("id, display_name, phone_number, status")
      .eq("organization_id", ctx.orgId)
      .eq("id", draft.channel_session_id)
      .maybeSingle();
    const s = sessao as { display_name: string | null; phone_number: string | null; status: string } | null;
    if (s) canal = { nome: s.display_name || s.phone_number || "WhatsApp", conectado: s.status === "WORKING" };
  }
  return {
    nome: (agente as { name: string }).name,
    versaoId: draft.id,
    numero: draft.version_number,
    jaPublicado: publicada !== null,
    canal,
  };
}

/** A recusa da publicação em palavras da pessoa (o código vem de `PUBLISH_ERROR_CODES`). */
function motivoDaRecusa(codigo: string): string {
  if (codigo.startsWith("credential_")) return "Falta uma chave de IA válida para este agente. Confira na tela de Credenciais de IA.";
  if (codigo.startsWith("channel_session_")) return "O canal ligado ao agente não foi encontrado ou está desconectado. Confira na tela Conexões.";
  if (codigo === "existing_version_requires_review") return "A versão no ar precisa ser revisada na tela do agente antes de publicar outra.";
  return "A publicação não passou na conferência. Abra o agente e confira a configuração.";
}

const agentePublicar = capacidade({
  nome: "agente_publicar",
  descricao:
    "Propõe PUBLICAR o rascunho de um agente de IA (`agente_id` vem de configuracao_agentes), o mesmo que o botão Publicar da tela do agente faz. ATENÇÃO: publicado, o agente passa a responder CLIENTES REAIS, sozinho, nos canais ligados a ele. Só proponha se a pessoa pedir para publicar. Quando ela pedir, chame esta ferramenta NESTA resposta (o cartão reforçado já é a confirmação; não pergunte antes se pode propor) e diga isso com clareza no mesmo texto; se ela ainda não testou, sugira testar (agente_testar). O cartão é reforçado: mostra os canais e a pessoa precisa digitar a palavra confirmar. Só administrador.",
  nivel: "sensivel",
  papelMinimo: "admin",
  alcanceNoClienteFinal: "liga_agente",
  rotaDaTela: { caminho: "/api/v1/ai/agents/[id]/publish", metodo: "POST" },
  entrada: z.object({ agente_id: z.string().uuid() }),
  temInverso: { capacidade: "agente_voltar_versao" },
  teste: TESTE_DA_PUBLICACAO,
  origem: { tipo: "tela", handler: "lib/ai/agents/publicar-pela-tela.ts#publicarVersaoDoAgente" },
  preparar: async ({ agente_id }, ctx) => {
    const t = (s: string) => traduzir(s, ctx.idioma);
    const r = await rascunhoParaPublicar(agente_id, ctx);
    const canais = r.canal
      ? `- ${r.canal.nome} (${r.canal.conectado ? t("conectado") : t("desconectado agora; ele responde quando o canal voltar")})`
      : `- ${t("Nenhum canal ligado a esta versão. Sem canal, a publicação pode ser recusada.")}`;
    return {
      resumo: [
        `${t("Publicar o agente")} “${r.nome}” (v${r.numero}${r.jaPublicado ? `, ${t("no lugar da versão que está no ar")}` : ""}).`,
        t("ATENÇÃO: depois da confirmação, este agente passa a responder clientes reais, sozinho, nos canais ligados a ele:"),
        canais,
        t("Se ainda não testou, teste antes: o teste é simulado e não fala com ninguém."),
        t("Para confirmar, digite a palavra confirmar."),
      ].join("\n"),
      itens: [{ id: agente_id, rotulo: r.nome }],
    };
  },
  executar: async ({ agente_id }, ctx) => {
    // Relê na hora do clique: publica o rascunho que existe AGORA (o mesmo da tela).
    const r = await rascunhoParaPublicar(agente_id, ctx);
    const p = await publicarVersaoDoAgente(
      dependencias.clienteDaPublicacao(),
      { organizationId: ctx.orgId, actorUserId: ctx.userId, apiTokenId: null, requestId: ctx.requestId, t: (s) => traduzir(s, ctx.idioma) },
      agente_id,
      r.versaoId,
    );
    if (!p.ok) return { publicado: false, aviso: traduzir(motivoDaRecusa(p.code), ctx.idioma), codigo: p.code };
    return { publicado: true, versao: r.numero };
  },
});

export const ESCRITAS_DA_PUBLICACAO: readonly Capacidade[] = [agentePublicar];
