import { notFound, redirect } from "next/navigation";

import { requireAuth, resolveActiveOrg } from "@/lib/auth/server";
import { ROLE_RANK } from "@/lib/auth/types";
import { conexoesDiretas, estadoDosComentarios } from "@/lib/channels/meta-social/store";
import {
  COLUNAS_DA_OPERACAO,
  COLUNAS_DA_REGRA,
  taxaDosUltimos7Dias,
  type OperacaoDoAgente,
  type RegraDaTela,
} from "@/lib/comentarios/agentes/servidor";
import { ABA_INICIAL, ehAbaDoAgenteDeComentarios, enderecoDaAba } from "@/lib/comentarios/agentes/tela";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import { logger } from "@/lib/logger";

import { EditorDoAgenteDeComentarios } from "../_components/EditorDoAgenteDeComentarios";
import type {
  ConexaoDaTela,
  CredencialDaTela,
  FonteDaTela,
  FunilDaTela,
  VersaoDaTela,
} from "../_components/tipos";

export const dynamic = "force-dynamic";

const COLUNAS_DA_VERSAO =
  "id, version_number, status, system_prompt, provider, model, credential_id, knowledge_source_ids, published_at";

/**
 * O editor do agente de comentários, uma sub-tela por aba (spec
 * `agente-de-comentarios.md`, seção 9.1). Gerente vê; só o administrador muda
 * (seção 8). Atendente e leitor não chegam aqui.
 */
export default async function AbaDoAgenteDeComentariosPage({
  params,
}: {
  params: Promise<{ id: string; aba: string }>;
}) {
  const { id, aba } = await params;
  if (!ehAbaDoAgenteDeComentarios(aba)) redirect(enderecoDaAba(id, ABA_INICIAL));

  const user = await requireAuth();
  const activeOrg = await resolveActiveOrg(user);
  if (!activeOrg) redirect("/app");
  if (ROLE_RANK[activeOrg.role] < ROLE_RANK.manager) redirect("/403");
  const org = activeOrg.orgId;
  const podeMudar = ROLE_RANK[activeOrg.role] >= ROLE_RANK.admin;

  const supabase = await createClient();
  const { data: agente } = await supabase
    .from("ai_agents")
    .select("id, name, channel, published_version_id, paused_at, archived_at, is_active, kind")
    .eq("organization_id", org)
    .eq("id", id)
    .maybeSingle();
  if (!agente) notFound();
  if (agente.channel !== "comments") redirect(`/app/ai/agents/${id}`);

  const admin = createAdminClient();
  const [versoesRes, operacaoRes, regrasRes, funisRes, etapasRes, fontesRes, credenciaisRes, taxa] = await Promise.all([
    supabase
      .from("ai_agent_versions")
      .select(COLUNAS_DA_VERSAO)
      .eq("organization_id", org)
      .eq("agent_id", id)
      .order("version_number", { ascending: false }),
    supabase.from("agentes_de_comentarios").select(COLUNAS_DA_OPERACAO).eq("organization_id", org).eq("agent_id", id).maybeSingle(),
    supabase
      .from("agentes_de_comentarios_canais")
      .select(COLUNAS_DA_REGRA)
      .eq("organization_id", org)
      .eq("agent_id", id)
      .order("prioridade", { ascending: true }),
    supabase.from("crm_pipelines").select("id, name").eq("organization_id", org).eq("is_archived", false).order("position"),
    supabase.from("crm_stages").select("id, pipeline_id, name, position").eq("organization_id", org).order("position"),
    supabase
      .from("ai_knowledge_sources")
      .select("id, name, source_type, is_active")
      .eq("organization_id", org)
      .eq("is_active", true)
      .order("created_at", { ascending: true }),
    supabase
      .from("ai_provider_credentials_safe")
      .select("id, provider, label, is_active")
      .eq("organization_id", org)
      .eq("is_active", true)
      // Só chave conferida: a publicação recusa a não validada
      // (`credential_not_validated`), então oferecê-la só levaria ao erro.
      .not("validated_at", "is", null),
    taxaDosUltimos7Dias(admin, org, id),
  ]);

  let conexoes: ConexaoDaTela[] = [];
  try {
    conexoes = (await conexoesDiretas(admin, org)).map((c) => ({
      id: c.id,
      rede: c.rede,
      nome:
        c.displayName ??
        (typeof c.metadata.meta_page_name === "string" ? c.metadata.meta_page_name : null) ??
        c.conta,
      modo: estadoDosComentarios(c).modo,
    }));
  } catch (erro) {
    logger.warn("[agente-de-comentarios] conexões não lidas", {
      organization_id: org,
      erro: erro instanceof Error ? erro.message : String(erro),
    });
  }

  // As regras de OUTROS agentes nas mesmas conexões: a aba Redes avisa quem
  // mais atende cada conexão e se ela já tem regra padrão.
  const { data: regrasDaOrg } = await admin
    .from("agentes_de_comentarios_canais")
    .select("agent_id, channel_session_id, padrao")
    .eq("organization_id", org)
    .neq("agent_id", id);

  const operacao = operacaoRes.data as OperacaoDoAgente | null;
  if (!operacao) notFound();
  const versoes = (versoesRes.data ?? []) as VersaoDaTela[];
  const publicada = versoes.find((v) => v.id === agente.published_version_id) ?? null;
  const rascunho = versoes.find((v) => v.status === "draft" && v.version_number > (publicada?.version_number ?? 0)) ?? null;
  const etapas = (etapasRes.data ?? []) as Array<{ id: string; pipeline_id: string; name: string }>;
  const funis: FunilDaTela[] = ((funisRes.data ?? []) as Array<{ id: string; name: string }>).map((f) => ({
    id: f.id,
    nome: f.name,
    etapas: etapas.filter((e) => e.pipeline_id === f.id).map((e) => ({ id: e.id, nome: e.name })),
  }));

  return (
    <div className="flex h-full flex-col gap-6 p-6">
      <EditorDoAgenteDeComentarios
        aba={aba}
        podeMudar={podeMudar}
        agente={{
          id: agente.id as string,
          nome: agente.name as string,
          published_version_id: (agente.published_version_id as string | null) ?? null,
          paused_at: (agente.paused_at as string | null) ?? null,
          archived_at: (agente.archived_at as string | null) ?? null,
        }}
        publicada={publicada}
        rascunho={rascunho}
        operacao={operacao}
        regras={(regrasRes.data ?? []) as RegraDaTela[]}
        regrasDeOutros={(regrasDaOrg ?? []) as Array<{ agent_id: string; channel_session_id: string; padrao: boolean }>}
        conexoes={conexoes}
        funis={funis}
        fontes={(fontesRes.data ?? []) as FonteDaTela[]}
        credenciais={(credenciaisRes.data ?? []) as CredencialDaTela[]}
        taxa={taxa}
      />
    </div>
  );
}
