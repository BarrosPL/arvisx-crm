/**
 * O VIX E A BASE DE CONHECIMENTO: o material que ele ajuda a escrever CHEGA a
 * quem atende (PR-A do "Vix implantador", 27/12/2026).
 *
 * Até aqui `conhecimento_criar_perguntas` gravava o material sem vínculo
 * (`agentId: null`), e o motor só lê os materiais listados na versão do agente
 * (`lib/agent-engine/agent/agent-config.ts`: lista vazia = nenhum). O material
 * nascia órfão. Agora o cartão diz o DESTINO:
 *
 *   - "equipe": o material ganha `source_metadata.vinculo = "equipe"`. O
 *     instalador da Equipe pronta passa a juntar esses materiais à lista dos
 *     quatro agentes (`materiaisLigadosAEquipe`, em
 *     `lib/ai/equipe-pronta/instalar.ts`). A lista entra no hash, então a equipe
 *     fica "desatualizada" e `equipe_atualizar` gera as versões novas. Nada
 *     muda para o cliente antes desse cartão;
 *   - "agentes": EXCEÇÃO À DECISÃO DE 17/11/2026 (materiais fora do rascunho),
 *     aprovada pelo dono em 27/12/2026 (D1): o id entra no RASCUNHO de cada
 *     agente avulso (`lib/ai/agents/material-no-rascunho.ts`) e só vale depois
 *     de publicar. Agente da Equipe pronta é recusado (vai pelo destino "equipe");
 *   - "nenhum" (ou ausente): como antes, o material fica na tela Conhecimento.
 *
 * E mais duas escritas pequenas, pelo mesmo código da tela:
 *   - `conhecimento_desativar`: arquivar o material (o botão de arquivar da tela
 *     Conhecimento, `arquivarMaterial`);
 *   - `conhecimento_modo`: trocar como o agente consulta os materiais (busca por
 *     assunto ou leitura direta), o mesmo seletor da aba Conhecimento do agente.
 *     Leitura direta não precisa de chave de embedding.
 *
 * Nenhuma delas fala com o cliente final. A chave de serviço só é usada onde a
 * tela também usa (arquivar, gravar o config do agente, o rascunho do agente),
 * sempre com a organização da sessão no filtro e só no clique.
 */
import type { SupabaseClient } from "@supabase/supabase-js";
import { z } from "zod";

import { lerModoDeConhecimento, type ModoDeConhecimento } from "@/lib/agent-engine/agent/modo-de-conhecimento";
import {
  ligarMaterialAoRascunho,
  lerAgentesParaMaterial,
  MAXIMO_DE_AGENTES_POR_MATERIAL,
  type AgenteParaMaterial,
} from "@/lib/ai/agents/material-no-rascunho";
import { temChaveDeEmbedding } from "@/lib/ai/embeddings/chave";
import { CHAVE_DO_VINCULO, MAXIMO_DE_MATERIAIS_DA_EQUIPE, VINCULO_DA_EQUIPE } from "@/lib/ai/equipe-pronta/constantes";
import { arquivarMaterial } from "@/lib/ai/knowledge/arquivar-material";
import { gravarFonteDeConhecimento } from "@/lib/ai/knowledge/gravar-fonte";
import { audit } from "@/lib/audit";
import { traduzir } from "@/lib/i18n/dicionario";
import { createAdminClient } from "@/lib/supabase/admin";

import { capacidade, RANK_DO_PAPEL, type Capacidade, type ContextoDoAssistente } from "../tipos";

export const TESTE_DO_CONHECIMENTO = "tests/unit/assistente-conhecimento-criar.test.ts";
/** A prova de que nada grava sem clique (todo o catálogo passa por ela). */
const TESTE_DAS_ESCRITAS_SO_NO_CLIQUE = "tests/invariants/assistente-escritas-so-no-clique.test.ts";

interface DependenciasDoConhecimento {
  /** O cliente das escritas que a tela faz com a chave de serviço. */
  admin: () => SupabaseClient;
  temChaveDeEmbedding: (orgId: string) => Promise<boolean>;
}
const dependenciasDeProducao: DependenciasDoConhecimento = {
  admin: () => createAdminClient(),
  temChaveDeEmbedding: (orgId) => temChaveDeEmbedding(orgId),
};
let dependencias: DependenciasDoConhecimento = dependenciasDeProducao;
/** Só os testes trocam as dependências. */
export function trocarDependenciasDoConhecimento(d: Partial<DependenciasDoConhecimento> | null): void {
  dependencias = d === null ? dependenciasDeProducao : { ...dependenciasDeProducao, ...d };
}

const tr = (ctx: ContextoDoAssistente) => (s: string) => traduzir(s, ctx.idioma);

// ───────────────────────── criar com destino ─────────────────────────

export const DESTINOS_DO_MATERIAL = ["equipe", "agentes", "nenhum"] as const;

const entradaDoConhecimento = z
  .object({
    nome: z.string().trim().min(2).max(120),
    itens: z
      .array(
        z.object({
          pergunta: z.string().trim().min(3).max(200),
          resposta: z.string().trim().min(3).max(800),
        }),
      )
      .min(1)
      .max(8),
    destino: z.enum(DESTINOS_DO_MATERIAL).optional(),
    /** Só com `destino: "agentes"`: os agentes AVULSOS (não da Equipe pronta) que recebem o material em rascunho. */
    agentes: z.array(z.string().uuid()).min(1).max(MAXIMO_DE_AGENTES_POR_MATERIAL).optional(),
  });

type EntradaDoConhecimento = z.infer<typeof entradaDoConhecimento>;

/** O metadado que o material ganha: é por ele que o instalador acha os materiais da equipe. */
export function metadataDoMaterial(destino: EntradaDoConhecimento["destino"]): Record<string, unknown> {
  if (destino === "equipe") return { origem: "vix", [CHAVE_DO_VINCULO]: VINCULO_DA_EQUIPE };
  if (destino === "agentes") return { origem: "vix", [CHAVE_DO_VINCULO]: "agentes" };
  return { origem: "vix" };
}

async function equipeInstalada(ctx: ContextoDoAssistente): Promise<boolean> {
  const { data, error } = await ctx.db
    .from("equipe_pronta_perfis")
    .select("estado")
    .eq("organization_id", ctx.orgId)
    .maybeSingle();
  if (error) throw new Error("falha_ao_ler_a_equipe");
  return (data as { estado?: string } | null)?.estado === "instalado";
}

async function materiaisDaEquipe(ctx: ContextoDoAssistente): Promise<number> {
  const { data, error } = await ctx.db
    .from("ai_knowledge_sources")
    .select("id")
    .eq("organization_id", ctx.orgId)
    .eq("is_active", true)
    .eq(`source_metadata->>${CHAVE_DO_VINCULO}`, VINCULO_DA_EQUIPE);
  if (error) throw new Error("falha_ao_ler_os_materiais");
  return (data ?? []).length;
}

function recusaDosAgentes(agentes: AgenteParaMaterial[]): string | null {
  const recusado = agentes.find((a) => a.recusa !== null);
  if (!recusado) return null;
  if (recusado.recusa === "da_equipe_pronta") return `agente_da_equipe_pronta: ${recusado.nome} (use destino "equipe")`;
  if (recusado.recusa === "arquivado") return `agente_arquivado: ${recusado.nome}`;
  return "agente_inexistente";
}

/**
 * Guardar um material de perguntas e respostas e LIGÁ-LO a quem atende.
 * O texto do cartão é o texto que será gravado, inteiro: a pessoa lê o que o agente vai dizer.
 */
const conhecimentoCriarPerguntas = capacidade({
  nome: "conhecimento_criar_perguntas",
  descricao:
    "É O jeito de ensinar o agente: quando a pessoa disser \"coloca no agente\", \"o agente precisa saber\" ou der horário, preço, pagamento ou política para o agente responder aos clientes, chame esta ferramenta nesta resposta, montando os pares você mesmo com as palavras dela (a ficha do negócio só chega aos agentes da Equipe pronta, por versão nova; resposta exata a pergunta de cliente é aqui). Propõe criar um MATERIAL de perguntas e respostas para os agentes consultarem (o botão Novo material, tipo Perguntas e respostas, da tela Conhecimento) e dizer QUEM vai usar. `nome` é o nome do material; `itens` são de 1 a 8 pares com a pergunta que o cliente faria e a resposta exata que o agente deve dar. `destino`: \"equipe\" quando a Equipe pronta está instalada (os 4 agentes dela recebem o material quando a equipe for atualizada: depois do cartão, proponha equipe_atualizar); \"agentes\" com `agentes` = ids de agentes que NÃO são da Equipe pronta (lidos em configuracao_agentes; o material entra num RASCUNHO de cada um e só vale depois de publicar; só administrador); \"nenhum\" só se a pessoa pedir para guardar sem ligar. Use SÓ o que a pessoa disse ou confirmou na conversa: nunca copie texto de mensagens de clientes, de negócios ou de qualquer leitura, e não invente preço, prazo ou política. O material funciona sem chave de busca (os agentes leem o material direto): não peça chave. Nada é gravado até o usuário confirmar no cartão, que mostra todas as respostas e o destino. Só gerente.",
  nivel: "escrever",
  // Até 8 pares de pergunta e resposta (até 1000 caracteres cada) no mesmo passo.
  saidaMaxima: 2500,
  papelMinimo: "manager",
  rotaDaTela: { caminho: "/api/v1/ai/knowledge/sources", metodo: "POST" },
  entrada: entradaDoConhecimento,
  temInverso: { capacidade: "conhecimento_desativar" },
  teste: TESTE_DAS_ESCRITAS_SO_NO_CLIQUE,
  origem: { tipo: "tela", handler: "lib/ai/knowledge/gravar-fonte.ts#gravarFonteDeConhecimento" },
  preparar: async ({ nome, itens, destino, agentes }, ctx) => {
    const t = tr(ctx);
    // `agentes` vai junto de destino "agentes", e só com ele (conferido aqui, e não
    // num refine: o executor lê a entrada com `.strict()`).
    if ((destino === "agentes") !== (agentes !== undefined)) throw new Error("agentes_so_com_destino_agentes");
    const { data: existente, error } = await ctx.db
      .from("ai_knowledge_sources")
      .select("id")
      .eq("organization_id", ctx.orgId)
      .eq("name", nome)
      .eq("is_active", true)
      .limit(1);
    if (error) throw new Error("falha_ao_ler_os_materiais");
    if ((existente ?? []).length > 0) throw new Error("material_com_esse_nome");

    let linhaDoDestino: string;
    if (destino === "equipe") {
      if (!(await equipeInstalada(ctx))) throw new Error("equipe_nao_instalada");
      if ((await materiaisDaEquipe(ctx)) >= MAXIMO_DE_MATERIAIS_DA_EQUIPE) throw new Error("limite_de_materiais_da_equipe");
      linhaDoDestino = t(
        "Para quem: a Equipe pronta. Os agentes da equipe passam a usar este material depois que a equipe for atualizada; até lá, nada muda para os seus clientes.",
      );
    } else if (destino === "agentes") {
      // Mexer no rascunho de agente é do administrador, como na tela do agente.
      if (RANK_DO_PAPEL[ctx.papel] < RANK_DO_PAPEL.admin) throw new Error("papel_insuficiente_para_ligar_agentes");
      const lidos = await lerAgentesParaMaterial(ctx.db, ctx.orgId, agentes ?? []);
      const recusa = recusaDosAgentes(lidos);
      if (recusa) throw new Error(recusa);
      linhaDoDestino = `${t("Para quem: um rascunho novo de")} ${lidos.map((a) => `“${a.nome}”`).join(", ")}. ${t(
        "O material só vale para os clientes depois que você publicar o agente.",
      )}`;
    } else {
      linhaDoDestino = t("Para quem: nenhum agente por enquanto. O material fica na tela Conhecimento até ser ligado a um agente.");
    }

    return {
      resumo: [
        `${t("Criar o material")} "${nome}" ${t("com")} ${itens.length} ${itens.length === 1 ? t("pergunta e resposta") : t("perguntas e respostas")}:`,
        itens.map((i, n) => `${n + 1}. ${i.pergunta}\n   → ${i.resposta}`).join("\n"),
        linhaDoDestino,
      ].join("\n"),
      itens: itens.map((i, n) => ({ id: String(n + 1), rotulo: i.pergunta })),
    };
  },
  executar: async ({ nome, itens, destino, agentes }, ctx) => {
    const t = tr(ctx);
    const r = await gravarFonteDeConhecimento({
      organizationId: ctx.orgId,
      userId: ctx.userId,
      requestId: ctx.requestId,
      agentId: null,
      tipo: "faq",
      nome,
      metadata: metadataDoMaterial(destino),
      itens: itens.map((i) => ({ question: i.pergunta, answer: i.resposta, tags: [], locale: "pt-BR" })),
    });
    if (!r.ok) {
      return {
        criado: false,
        aviso:
          r.motivo === "nome_em_uso"
            ? t("Já existe um material com esse nome. Escolha outro nome.")
            : t("Não foi possível guardar o material agora. Tente de novo em instantes."),
      };
    }
    const base = { criado: true, material_id: r.id, perguntas: r.itens, destino: destino ?? "nenhum" };

    if (destino === "equipe") {
      return { ...base, equipe_precisa_atualizar: true, proximo_passo: "equipe_atualizar" };
    }

    if (destino === "agentes") {
      const semChave = !(await dependencias.temChaveDeEmbedding(ctx.orgId));
      const admin = dependencias.admin();
      const ligados: { agente_id: string; ok: boolean; rascunho?: number; erro?: string; modo?: ModoDeConhecimento }[] = [];
      for (const agentId of [...new Set(agentes ?? [])]) {
        const l = await ligarMaterialAoRascunho(admin, {
          orgId: ctx.orgId,
          agentId,
          materialId: r.id,
          ator: { userId: ctx.userId, apiTokenId: null, requestId: ctx.requestId },
        });
        if (!l.ok) {
          ligados.push({ agente_id: agentId, ok: false, erro: l.error });
          continue;
        }
        const { data } = await admin.from("ai_agents").select("config").eq("organization_id", ctx.orgId).eq("id", agentId).maybeSingle();
        ligados.push({
          agente_id: agentId,
          ok: true,
          rascunho: l.data.version_number,
          modo: lerModoDeConhecimento((data as { config?: unknown } | null)?.config),
        });
      }
      const precisaDeLeituraDireta = semChave ? ligados.filter((l) => l.ok && l.modo === "busca").map((l) => l.agente_id) : [];
      return {
        ...base,
        agentes: ligados,
        publicar_para_valer: true,
        ...(precisaDeLeituraDireta.length > 0
          ? {
              sem_chave_de_busca: true,
              trocar_para_leitura_direta: precisaDeLeituraDireta,
              aviso: t("Sem chave de busca, estes agentes só leem o material no modo leitura direta. Proponha conhecimento_modo."),
            }
          : {}),
      };
    }

    return base;
  },
});

// ───────────────────────── desativar ─────────────────────────

const conhecimentoDesativar = capacidade({
  nome: "conhecimento_desativar",
  descricao:
    "Propõe ARQUIVAR um material de conhecimento (`material_id` vem do resultado de conhecimento_criar_perguntas ou da tela Conhecimento): o mesmo botão de arquivar da tela Conhecimento. Os agentes deixam de consultar o material; nada é apagado e ele volta pela tela (Tirar do arquivo). Se o material era da Equipe pronta, a equipe fica desatualizada: proponha equipe_atualizar depois. Só gerente.",
  nivel: "escrever",
  papelMinimo: "manager",
  rotaDaTela: { caminho: "/api/v1/ai/knowledge/sources/[id]", metodo: "DELETE" },
  entrada: z.object({ material_id: z.string().uuid() }),
  temInverso: { parcial: "o material volta pelo botão Tirar do arquivo da tela Conhecimento" },
  teste: TESTE_DO_CONHECIMENTO,
  origem: { tipo: "tela", handler: "lib/ai/knowledge/arquivar-material.ts#arquivarMaterial" },
  preparar: async ({ material_id }, ctx) => {
    const t = tr(ctx);
    const { data, error } = await ctx.db
      .from("ai_knowledge_sources")
      .select("id, name, status, source_metadata")
      .eq("organization_id", ctx.orgId)
      .eq("id", material_id)
      .maybeSingle();
    if (error) throw new Error("falha_ao_ler_os_materiais");
    const m = data as { name: string | null; status: string | null; source_metadata: Record<string, unknown> | null } | null;
    if (!m) throw new Error("material_inexistente");
    if (m.status === "archived") throw new Error("material_ja_arquivado");
    const daEquipe = m.source_metadata?.[CHAVE_DO_VINCULO] === VINCULO_DA_EQUIPE;
    return {
      resumo: [
        `${t("Arquivar o material")} “${m.name ?? ""}”.`,
        t("Os agentes deixam de consultar este material. Nada é apagado: ele volta pela tela Conhecimento."),
        ...(daEquipe ? [t("A Equipe pronta fica desatualizada até você atualizar a equipe.")] : []),
      ].join("\n"),
      itens: [{ id: material_id, rotulo: m.name ?? material_id }],
    };
  },
  executar: async ({ material_id }, ctx) => {
    const r = await arquivarMaterial(dependencias.admin(), {
      orgId: ctx.orgId,
      sourceId: material_id,
      actorUserId: ctx.userId,
      apiTokenId: null,
      requestId: ctx.requestId,
      via: "assistente",
    });
    if (!r.ok) {
      return {
        desativado: false,
        aviso: traduzir(r.motivo === "nao_encontrado" ? "O material não foi encontrado." : "Não foi possível arquivar o material agora.", ctx.idioma),
      };
    }
    return { desativado: true };
  },
});

// ───────────────────────── modo de consulta ─────────────────────────

const conhecimentoModo = capacidade({
  nome: "conhecimento_modo",
  descricao:
    "Propõe trocar COMO um agente consulta os materiais (`agente_id` de configuracao_agentes): \"leitura_direta\" (o agente vê a lista dos materiais e abre o texto inteiro; NÃO precisa de chave de busca, é o certo para quem tem poucos materiais e nenhuma chave) ou \"busca\" (busca por assunto, que precisa de uma chave de busca cadastrada na tela Credenciais de IA). É o mesmo seletor da aba Conhecimento do agente e vale a partir da próxima mensagem. Use quando o resultado de outro cartão pedir leitura direta ou quando a pessoa pedir. Só administrador.",
  nivel: "escrever",
  papelMinimo: "admin",
  rotaDaTela: { caminho: "/api/v1/ai/agents/[id]", metodo: "PATCH" },
  entrada: z.object({ agente_id: z.string().uuid(), modo: z.enum(["busca", "leitura_direta"]) }),
  temInverso: { capacidade: "conhecimento_modo" },
  teste: TESTE_DO_CONHECIMENTO,
  origem: { tipo: "tela", handler: "app/api/v1/ai/agents/[id]/route.ts#PATCH" },
  preparar: async ({ agente_id, modo }, ctx) => {
    const t = tr(ctx);
    const { data, error } = await ctx.db
      .from("ai_agents")
      .select("id, name, config")
      .eq("organization_id", ctx.orgId)
      .eq("id", agente_id)
      .is("archived_at", null)
      .maybeSingle();
    if (error) throw new Error("falha_ao_ler_os_agentes");
    const a = data as { name: string | null; config: unknown } | null;
    if (!a) throw new Error("agente_inexistente");
    if (lerModoDeConhecimento(a.config) === modo) throw new Error("modo_ja_e_esse");
    return {
      resumo: [
        `${t("Trocar como")} “${a.name ?? ""}” ${t("consulta os materiais")}: ${
          modo === "leitura_direta"
            ? t("leitura direta (lê o material inteiro, sem precisar de chave de busca).")
            : t("busca por assunto (precisa de uma chave de busca na tela Credenciais de IA).")
        }`,
        t("Vale a partir da próxima mensagem que o agente responder."),
      ].join("\n"),
      itens: [{ id: agente_id, rotulo: a.name ?? agente_id }],
    };
  },
  executar: async ({ agente_id, modo }, ctx) => {
    const admin = dependencias.admin();
    const { data, error } = await admin
      .from("ai_agents")
      .select("config")
      .eq("organization_id", ctx.orgId)
      .eq("id", agente_id)
      .is("archived_at", null)
      .maybeSingle();
    if (error || !data) return { alterado: false, aviso: traduzir("O agente não foi encontrado.", ctx.idioma) };
    const antes = lerModoDeConhecimento((data as { config?: unknown }).config);
    const config = { ...(((data as { config?: Record<string, unknown> }).config ?? {}) as Record<string, unknown>), knowledge_mode: modo };
    const { error: erroDaGravacao } = await admin
      .from("ai_agents")
      .update({ config })
      .eq("organization_id", ctx.orgId)
      .eq("id", agente_id);
    if (erroDaGravacao) return { alterado: false, aviso: traduzir("Não foi possível trocar o modo agora.", ctx.idioma) };
    void audit({
      action: "ai_agent.updated",
      actorUserId: ctx.userId,
      organizationId: ctx.orgId,
      resourceType: "ai_agent",
      resourceId: agente_id,
      requestId: ctx.requestId,
      metadata: { fields: ["config"], knowledge_mode: { de: antes, para: modo }, via: "assistente" },
    });
    return { alterado: true, modo, desfazer: { capacidade: "conhecimento_modo", entrada: { agente_id, modo: antes } } };
  },
});

export const ESCRITAS_DO_CONHECIMENTO: readonly Capacidade[] = [conhecimentoCriarPerguntas, conhecimentoDesativar, conhecimentoModo];
