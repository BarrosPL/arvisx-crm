/**
 * OS CARTÕES REFORÇADOS DA FASE 1 (decisão do dono de 25/12/2026, item 5).
 *
 * A regra do dono: o Vix LIGA a configuração; quem manda mensagem ao cliente é
 * o agente ou a automação, e quem decide ligar é o dono, no cartão REFORÇADO
 * (nível `sensivel`: a pessoa digita a palavra confirmar). Mandar mensagem,
 * marcar horário e enviar proposta ao cliente final continuam proibidos
 * (`../cliente-final.ts`).
 *
 *  - `automacao_ligar` / `automacao_desligar`: liga ou desliga uma regra
 *    automática que a EQUIPE escreveu (o Vix não cria nem edita regra), pelo
 *    mesmo código do MCP (`definirRegraAtiva`), com as mesmas recusas da tela;
 *  - `equipe_ativar_para_todos` / `equipe_pausar`: abre a Equipe pronta para
 *    todos os clientes (mesmo checklist da tela, `ativarEquipePronta`); o
 *    desfazer é pausar (não existe "voltar ao ensaio" na tela);
 *  - `agente_voltar_versao`: volta um agente para uma versão anterior
 *    (`reverterParaVersao`, o botão Reverter da tela); o desfazer é voltar de
 *    novo para a versão que estava no ar;
 *  - `modelo_pronto_instalar`: instala um modelo pronto do ramo
 *    (`instalarPacote`); o desfazer exige o dono da conta e uma palavra, e fica
 *    na tela Modelos prontos;
 *  - `produto_criar` (até 5 por cartão) / `produto_arquivar`;
 *  - `propostas_estado` (leitura) / `propostas_ligar` / `propostas_desligar`:
 *    o módulo Propostas da empresa. Ligar NÃO envia proposta a ninguém.
 *
 * Todas são `sensivel`. Só as três primeiras alcançam o cliente final (ligam
 * quem fala com ele) e declaram `alcanceNoClienteFinal`; as demais são
 * configuração interna, reforçadas por decisão do dono.
 *
 * Chave de serviço: só onde a tela também usa (ativar a equipe, voltar versão
 * de agente, gravar a configuração de Propostas, conferir o módulo de
 * Propostas), sempre com a organização da SESSÃO no filtro e só no clique.
 */
import type { SupabaseClient } from "@supabase/supabase-js";
import type pg from "pg";
import { z } from "zod";

import { getRequestPool } from "@/lib/agent-engine/db/request-pool";
import { lerEstadoDaEquipe } from "@/lib/ai/equipe-pronta/estado";
import { EquipeProntaError } from "@/lib/ai/equipe-pronta/instalar";
import { ativarEquipePronta, pausarEquipePronta } from "@/lib/ai/equipe-pronta/modo";
import { portasDoEstadoDeProducao } from "@/lib/ai/equipe-pronta/portas-do-estado";
import { reverterParaVersao } from "@/lib/ai/agents/edicao";
import { ApiError } from "@/lib/api/types";
import { audit } from "@/lib/audit";
import { moedaDaOrganizacao } from "@/lib/catalogo/moeda-da-org";
import { configDaEstadia, GATILHO_DA_ESTADIA, MENSAGEM_DA_CONFIG_DA_ESTADIA } from "@/lib/hotelaria/gatilhos";
import { traduzir } from "@/lib/i18n/dicionario";
import { moduloLigado } from "@/lib/instalacao/modulos";
import { definirRegraAtiva, listarRegrasAutomaticas } from "@/lib/operacao/regras-automaticas";
import { RAMOS, pacoteDoRamo } from "@/lib/pacotes-de-ramo";
import { instalarPacote, previaDoPacote, type ItemDaPrevia } from "@/lib/pacotes-de-ramo/motor";
import { COLUNAS_DO_PRODUTO, produtoCreateSchema } from "@/lib/schemas/produtos";
import { createAdminClient } from "@/lib/supabase/admin";

import { capacidade, type Capacidade, type ContextoDoAssistente } from "../tipos";

export const TESTE_DOS_CARTOES_REFORCADOS = "tests/unit/assistente-cartoes-reforcados.test.ts";

const PALAVRA = "Para confirmar, digite a palavra confirmar.";

interface DependenciasDosCartoes {
  /** O cliente de serviço (equipe, versão de agente, Propostas). */
  admin: () => SupabaseClient;
  pool: () => pg.Pool;
}
const dependenciasDeProducao: DependenciasDosCartoes = {
  admin: () => createAdminClient(),
  pool: () => getRequestPool(),
};
let dependencias: DependenciasDosCartoes = dependenciasDeProducao;
/** Só os testes trocam as dependências. */
export function trocarDependenciasDosCartoes(d: Partial<DependenciasDosCartoes> | null): void {
  dependencias = d === null ? dependenciasDeProducao : { ...dependenciasDeProducao, ...d };
}

const tr = (ctx: ContextoDoAssistente) => (s: string) => traduzir(s, ctx.idioma);

// ───────────────────────── regras automáticas ─────────────────────────

function depsDaOperacao(ctx: ContextoDoAssistente) {
  // Cliente de SESSÃO: a RLS de `automation_rules` já exige gerente para gravar.
  return { supabase: ctx.db, organizationId: ctx.orgId, actor: { type: "user" as const, id: ctx.userId, role: ctx.papel }, requestId: ctx.requestId };
}

async function regraDaEmpresa(id: string, ctx: ContextoDoAssistente) {
  const regras = await listarRegrasAutomaticas(depsDaOperacao(ctx) as never);
  const r = regras.find((x) => x.id === id);
  if (!r) throw new Error("regra_inexistente");
  return r;
}

/** A mesma recusa do PATCH da tela que o `definirRegraAtiva` não repete: a data da estadia sem configuração. */
async function estadiaSemConfiguracao(id: string, ctx: ContextoDoAssistente): Promise<boolean> {
  const { data } = await ctx.db
    .from("automation_rules")
    .select("trigger_event, trigger_config")
    .eq("organization_id", ctx.orgId)
    .eq("id", id)
    .maybeSingle();
  const linha = data as { trigger_event?: string; trigger_config?: unknown } | null;
  return linha?.trigger_event === GATILHO_DA_ESTADIA && !configDaEstadia(linha.trigger_config);
}

function falhaDaOperacao(e: unknown, ctx: ContextoDoAssistente) {
  if (e instanceof ApiError && e.status < 500) return { feito: false, aviso: traduzir(e.message, ctx.idioma) };
  throw e;
}

const entradaDaRegra = z.object({ regra_id: z.string().uuid() });

const automacaoLigar = capacidade({
  nome: "automacao_ligar",
  descricao:
    "Propõe LIGAR uma regra automática que a equipe já escreveu (`regra_id` vem de crm_list_automation_rules). ATENÇÃO: ligada, a regra dispara sozinha em todo evento que casar, e se ela manda mensagem, fala com CLIENTES REAIS. Você não cria nem edita regra. Só proponha se a pessoa pedir; antes, diga o que a regra faz (as ações) e que a partir daí ela age sozinha. O cartão é reforçado (a pessoa digita confirmar). Desfazer: automacao_desligar. Só gerente.",
  nivel: "sensivel",
  papelMinimo: "manager",
  alcanceNoClienteFinal: "liga_automacao",
  rotaDaTela: { caminho: "/api/v1/automation-rules/[id]", metodo: "PATCH" },
  entrada: entradaDaRegra,
  temInverso: { capacidade: "automacao_desligar" },
  teste: TESTE_DOS_CARTOES_REFORCADOS,
  origem: { tipo: "tela", handler: "lib/operacao/regras-automaticas.ts#definirRegraAtiva" },
  preparar: async ({ regra_id }, ctx) => {
    const t = tr(ctx);
    const r = await regraDaEmpresa(regra_id, ctx);
    if (r.is_active) throw new Error("ja_ligada");
    const mandaMensagem = r.acoes.some((a) => /message|whatsapp|email|mensagem/i.test(a));
    return {
      resumo: [
        `${t("Ligar a regra automática")} “${r.name}”.`,
        `${t("Ações da regra")}: ${r.acoes.join(", ") || "—"}.`,
        mandaMensagem
          ? t("ATENÇÃO: a partir daqui esta automação manda mensagem a clientes reais, sozinha, toda vez que o gatilho acontecer.")
          : t("ATENÇÃO: a partir daqui esta automação age sozinha toda vez que o gatilho acontecer."),
        t("Para desfazer, peça ao Vix para desligar a regra (ou desligue na tela Automações)."),
        t(PALAVRA),
      ].join("\n"),
      itens: [{ id: regra_id, rotulo: r.name }],
    };
  },
  executar: async ({ regra_id }, ctx) => {
    if (await estadiaSemConfiguracao(regra_id, ctx)) return { ligada: false, aviso: traduzir(MENSAGEM_DA_CONFIG_DA_ESTADIA, ctx.idioma) };
    try {
      const r = await definirRegraAtiva(depsDaOperacao(ctx) as never, { id: regra_id, ativa: true });
      return { ligada: r.is_active, regra: r.name, desfazer: { capacidade: "automacao_desligar", entrada: { regra_id } } };
    } catch (e) {
      return falhaDaOperacao(e, ctx);
    }
  },
});

const automacaoDesligar = capacidade({
  nome: "automacao_desligar",
  descricao:
    "Propõe DESLIGAR uma regra automática (`regra_id` vem de crm_list_automation_rules). Desligada, a regra para de disparar; nada é apagado. É o desfazer de automacao_ligar. Só gerente.",
  nivel: "sensivel",
  papelMinimo: "manager",
  rotaDaTela: { caminho: "/api/v1/automation-rules/[id]", metodo: "PATCH" },
  entrada: entradaDaRegra,
  temInverso: { capacidade: "automacao_ligar" },
  teste: TESTE_DOS_CARTOES_REFORCADOS,
  origem: { tipo: "tela", handler: "lib/operacao/regras-automaticas.ts#definirRegraAtiva" },
  preparar: async ({ regra_id }, ctx) => {
    const t = tr(ctx);
    const r = await regraDaEmpresa(regra_id, ctx);
    if (!r.is_active) throw new Error("ja_desligada");
    return {
      resumo: [`${t("Desligar a regra automática")} “${r.name}”.`, t("Ela para de disparar; nada é apagado."), t(PALAVRA)].join("\n"),
      itens: [{ id: regra_id, rotulo: r.name }],
    };
  },
  executar: async ({ regra_id }, ctx) => {
    try {
      const r = await definirRegraAtiva(depsDaOperacao(ctx) as never, { id: regra_id, ativa: false });
      return { desligada: !r.is_active, regra: r.name, desfazer: { capacidade: "automacao_ligar", entrada: { regra_id } } };
    } catch (e) {
      return falhaDaOperacao(e, ctx);
    }
  },
});

// ───────────────────────── Equipe pronta ─────────────────────────

function falhaDaEquipe(e: unknown, ctx: ContextoDoAssistente) {
  if (e instanceof EquipeProntaError) {
    const pendentes = (e.detalhes?.pendentes as { texto?: string }[] | undefined)?.map((p) => p.texto).filter(Boolean);
    return { feito: false, aviso: traduzir(e.message, ctx.idioma), ...(pendentes?.length ? { pendentes } : {}) };
  }
  throw e;
}

const equipeAtivarParaTodos = capacidade({
  nome: "equipe_ativar_para_todos",
  descricao:
    "Propõe ATIVAR a Equipe pronta PARA TODOS os clientes (sair do ensaio), o mesmo botão Ativar para todos da tela Equipe pronta. ATENÇÃO: ativada, a equipe responde CLIENTES REAIS no WhatsApp ligado. Só proponha se a pessoa pedir; antes, diga isso com clareza. Se o checklist da tela tiver item pendente, o cartão não nasce: conte o que falta. Desfazer: equipe_pausar. Só administrador.",
  nivel: "sensivel",
  papelMinimo: "admin",
  alcanceNoClienteFinal: "liga_agente",
  rotaDaTela: { caminho: "/api/v1/ai/equipe-pronta/ativar", metodo: "POST" },
  entrada: z.object({}),
  temInverso: { capacidade: "equipe_pausar" },
  teste: TESTE_DOS_CARTOES_REFORCADOS,
  origem: { tipo: "tela", handler: "lib/ai/equipe-pronta/modo.ts#ativarEquipePronta" },
  preparar: async (_e, ctx) => {
    const t = tr(ctx);
    const admin = dependencias.admin();
    const estado = await lerEstadoDaEquipe(dependencias.pool(), portasDoEstadoDeProducao(admin), ctx.orgId);
    if (estado.estado !== "instalado") throw new Error("equipe_nao_instalada");
    if (estado.modo === "ativo") throw new Error("equipe_ja_ativa");
    if (!estado.pode_ativar) {
      const falta = estado.checklist.filter((i) => !i.ok).map((i) => i.texto);
      throw new Error(`checklist_pendente: ${falta.join("; ")}`);
    }
    return {
      resumo: [
        t("Ativar a Equipe pronta para todos os clientes."),
        `${t("Agentes")}: ${estado.agentes.map((a) => a.nome).join(", ")}.`,
        t("ATENÇÃO: a partir daqui os agentes da equipe respondem clientes reais, sozinhos, no WhatsApp ligado."),
        t("Para desfazer, peça ao Vix para pausar a equipe (ou pause na tela Equipe pronta)."),
        t(PALAVRA),
      ].join("\n"),
      itens: [{ id: ctx.orgId, rotulo: t("Equipe pronta") }],
    };
  },
  executar: async (_e, ctx) => {
    const admin = dependencias.admin();
    try {
      const r = await ativarEquipePronta(dependencias.pool(), admin, portasDoEstadoDeProducao(admin), { orgId: ctx.orgId, userId: ctx.userId });
      void audit({
        action: "ai.equipe_pronta_ativada",
        actorUserId: ctx.userId,
        organizationId: ctx.orgId,
        resourceType: "equipe_pronta_perfis",
        resourceId: ctx.orgId,
        requestId: ctx.requestId,
        metadata: { channel_session_id: r.channel_session_id, via: "assistente" },
      });
      return { ativada: true, desfazer: { capacidade: "equipe_pausar", entrada: {} } };
    } catch (e) {
      return falhaDaEquipe(e, ctx);
    }
  },
});

const equipePausar = capacidade({
  nome: "equipe_pausar",
  descricao:
    "Propõe PAUSAR a Equipe pronta: os agentes da equipe param de responder (o canal e o modo ficam como estão; retomar é pela tela Equipe pronta). É o desfazer de equipe_ativar_para_todos. Só administrador.",
  nivel: "sensivel",
  papelMinimo: "admin",
  rotaDaTela: { caminho: "/api/v1/ai/equipe-pronta/pausar", metodo: "POST" },
  entrada: z.object({}),
  temInverso: { parcial: "retomar a equipe é pelo botão Retomar da tela Equipe pronta" },
  teste: TESTE_DOS_CARTOES_REFORCADOS,
  origem: { tipo: "tela", handler: "lib/ai/equipe-pronta/modo.ts#pausarEquipePronta" },
  preparar: async (_e, ctx) => {
    const t = tr(ctx);
    return {
      resumo: [t("Pausar a Equipe pronta: os agentes da equipe param de responder."), t("Retomar é pela tela Equipe pronta."), t(PALAVRA)].join("\n"),
      itens: [{ id: ctx.orgId, rotulo: t("Equipe pronta") }],
    };
  },
  executar: async (_e, ctx) => {
    try {
      const r = await pausarEquipePronta(dependencias.pool(), { orgId: ctx.orgId, userId: ctx.userId });
      void audit({
        action: "ai.equipe_pronta_pausada",
        actorUserId: ctx.userId,
        organizationId: ctx.orgId,
        resourceType: "equipe_pronta_perfis",
        resourceId: ctx.orgId,
        requestId: ctx.requestId,
        metadata: { modo: r.modo, agentes_pausados: r.agentes_pausados, via: "assistente" },
      });
      return { pausada: true, agentes_pausados: r.agentes_pausados.length };
    } catch (e) {
      return falhaDaEquipe(e, ctx);
    }
  },
});

// ───────────────────────── voltar versão de agente ─────────────────────────

interface VersaoDoAgente {
  id: string;
  version_number: number;
}

async function agenteEVersao(agenteId: string, numero: number, ctx: ContextoDoAssistente) {
  const { data: agente, error } = await ctx.db
    .from("ai_agents")
    .select("id, name, published_version_id, archived_at")
    .eq("organization_id", ctx.orgId)
    .eq("id", agenteId)
    .maybeSingle();
  if (error) throw new Error("falha_ao_ler_o_agente");
  if (!agente) throw new Error("agente_inexistente");
  const a = agente as { id: string; name: string; published_version_id: string | null; archived_at: string | null };
  if (a.archived_at) throw new Error("agente_arquivado");
  const { data: versoes } = await ctx.db
    .from("ai_agent_versions")
    .select("id, version_number")
    .eq("organization_id", ctx.orgId)
    .eq("agent_id", agenteId);
  const lista = (versoes ?? []) as VersaoDoAgente[];
  const alvo = lista.find((v) => v.version_number === numero);
  if (!alvo) throw new Error("versao_inexistente");
  const noAr = lista.find((v) => v.id === a.published_version_id) ?? null;
  return { nome: a.name, alvo, noAr };
}

const agenteVoltarVersao = capacidade({
  nome: "agente_voltar_versao",
  descricao:
    "Propõe VOLTAR um agente de IA para uma versão anterior (`agente_id` e o NÚMERO da versão, `versao`), o mesmo que o botão Reverter da tela do agente: copia aquela versão numa nova e a publica (o histórico fica). ATENÇÃO: a versão volta a responder CLIENTES REAIS na hora. Só proponha se a pessoa pedir; antes, diga isso. Desfazer: voltar de novo para a versão que estava no ar. Só administrador.",
  nivel: "sensivel",
  papelMinimo: "admin",
  alcanceNoClienteFinal: "liga_agente",
  // Não há rota de API: a tela usa a server action `revertToVersionAction`, que chama a mesma função.
  rotaDaTela: { caminho: "/api/v1/ai/agents/[id]/rollback", metodo: "POST" },
  entrada: z.object({ agente_id: z.string().uuid(), versao: z.number().int().min(1) }),
  temInverso: { capacidade: "agente_voltar_versao" },
  teste: TESTE_DOS_CARTOES_REFORCADOS,
  origem: { tipo: "tela", handler: "lib/ai/agents/edicao.ts#reverterParaVersao" },
  preparar: async ({ agente_id, versao }, ctx) => {
    const t = tr(ctx);
    const r = await agenteEVersao(agente_id, versao, ctx);
    if (r.noAr && r.noAr.version_number === versao) throw new Error("versao_ja_no_ar");
    return {
      resumo: [
        `${t("Voltar o agente")} “${r.nome}” ${t("para a versão")} v${versao}${r.noAr ? ` (${t("no lugar da")} v${r.noAr.version_number})` : ""}.`,
        t("ATENÇÃO: a partir daqui este agente responde clientes reais com as instruções da versão escolhida."),
        r.noAr ? `${t("Para desfazer, peça ao Vix para voltar à versão")} v${r.noAr.version_number}.` : "",
        t(PALAVRA),
      ]
        .filter(Boolean)
        .join("\n"),
      itens: [{ id: agente_id, rotulo: r.nome }],
    };
  },
  executar: async ({ agente_id, versao }, ctx) => {
    const r = await agenteEVersao(agente_id, versao, ctx);
    const v = await reverterParaVersao(dependencias.admin(), {
      orgId: ctx.orgId,
      agentId: agente_id,
      versionId: r.alvo.id,
      ator: { userId: ctx.userId, apiTokenId: null, requestId: ctx.requestId },
    });
    if (!v.ok) return { voltou: false, aviso: traduzir("A versão não pôde voltar. Abra o agente e confira a configuração.", ctx.idioma), codigo: v.error };
    return {
      voltou: true,
      nova_versao: v.data.new_version_number,
      copiada_de: versao,
      ...(r.noAr ? { desfazer: { capacidade: "agente_voltar_versao", entrada: { agente_id, versao: r.noAr.version_number } } } : {}),
    };
  },
});

// ───────────────────────── modelo pronto ─────────────────────────

const ROTULO_DA_ACAO: Record<string, string> = {
  criar: "entra",
  conflito: "já existe com o mesmo nome: usa o que já existe",
  instalado: "já instalado",
  rascunho: "entra como rascunho",
  fora: "fica de fora",
};

const entradaDoModelo = z.object({
  ramo: z.enum(RAMOS),
  /** As respostas às perguntas do modelo, quando a pessoa já deu (chave curta → texto). */
  respostas: z.record(z.string().regex(/^[a-z_]{1,40}$/), z.string().trim().max(2000)).optional(),
});

function decisoesDaPrevia(itens: ItemDaPrevia[]): Record<string, "usar_existente"> {
  // D3: o motor sugere usar o que já existe; o cartão diz isso, e a pessoa confirma.
  return Object.fromEntries(itens.filter((i) => i.acao === "conflito").map((i) => [i.decisao, "usar_existente" as const]));
}

const modeloProntoInstalar = capacidade({
  nome: "modelo_pronto_instalar",
  descricao:
    "Propõe INSTALAR um modelo pronto do ramo (`ramo`: imigracao, estetica, imobiliaria ou advocacia), o mesmo botão Instalar da tela Modelos prontos: funil, etiquetas, respostas prontas e o resto do pacote. O cartão mostra o que entra, o que já existe (usa o que existe) e o que fica de fora. Nada fala com cliente. Desfazer é pela tela Modelos prontos (pede o dono da conta). Só administrador.",
  nivel: "sensivel",
  papelMinimo: "admin",
  saidaMaxima: 1500,
  rotaDaTela: { caminho: "/api/v1/pacotes-de-ramo/[ramo]/instalar", metodo: "POST" },
  entrada: entradaDoModelo,
  temInverso: { parcial: "o desfazer do modelo pronto é pela tela Modelos prontos e exige o dono da conta e uma palavra" },
  teste: TESTE_DOS_CARTOES_REFORCADOS,
  origem: { tipo: "tela", handler: "lib/pacotes-de-ramo/motor/instalar.ts#instalarPacote" },
  preparar: async ({ ramo }, ctx) => {
    const t = tr(ctx);
    const pacote = pacoteDoRamo(ramo);
    if (!pacote) throw new Error("modelo_inexistente");
    const previa = await previaDoPacote(dependencias.pool(), ctx.orgId, pacote);
    const linhas = previa.itens.slice(0, 25).map((i) => `- ${i.nome}: ${t(ROTULO_DA_ACAO[i.acao] ?? i.acao)}`);
    if (previa.itens.length > 25) linhas.push(`- … ${t("e mais")} ${previa.itens.length - 25}`);
    return {
      resumo: [
        `${t("Instalar o modelo pronto")} “${pacote.nome}”.`,
        ...linhas,
        t("Nada fala com clientes. O desfazer é pela tela Modelos prontos."),
        t(PALAVRA),
      ].join("\n"),
      itens: [{ id: ramo, rotulo: pacote.nome }],
    };
  },
  executar: async ({ ramo, respostas }, ctx) => {
    const pacote = pacoteDoRamo(ramo);
    if (!pacote) return { instalado: false, aviso: traduzir("Modelo pronto não encontrado.", ctx.idioma) };
    const pool = dependencias.pool();
    // Relê a prévia na hora do clique: um conflito novo também usa o que já existe.
    const previa = await previaDoPacote(pool, ctx.orgId, pacote);
    const r = await instalarPacote(pool, { orgId: ctx.orgId, userId: ctx.userId }, pacote, {
      modo: "vix_pra_mim",
      respostas: respostas ?? {},
      decisoes: decisoesDaPrevia(previa.itens),
    });
    if (r.tipo === "conflitos") return { instalado: false, aviso: traduzir("Algumas coisas já existem com o mesmo nome. Resolva na tela Modelos prontos.", ctx.idioma) };
    if (r.escritas > 0) {
      void audit({
        action: "pacote.instalado",
        actorUserId: ctx.userId,
        organizationId: ctx.orgId,
        resourceType: "pacote_instalacoes",
        resourceId: r.instalacaoId,
        requestId: ctx.requestId,
        metadata: { pacote_id: pacote.id, versao: pacote.versao, modo: "vix_pra_mim", estado: r.estado, pecas_que_falharam: r.pecasQueFalharam, via: "assistente" },
      });
    }
    return { instalado: true, estado: r.estado, pecas_que_falharam: r.pecasQueFalharam, desfazer: "pela tela Modelos prontos" };
  },
});

// ───────────────────────── produtos ─────────────────────────

const MAXIMO_DE_PRODUTOS = 5;

const produtoDaEntrada = z.object({
  codigo: z.string().trim().min(1).max(60),
  nome: z.string().trim().min(2).max(200),
  /** Em centavos, na moeda da empresa (a moeda vem da empresa, nunca daqui). */
  preco_cents: z.number().int().min(0),
  descricao: z.string().trim().max(2000).optional(),
  categoria: z.string().trim().max(80).optional(),
  /** Serviço não tem estoque: sem estoque controlado, o agente oferece sempre. */
  controla_estoque: z.boolean().optional(),
});

function preco(cents: number, moeda: string, idioma: string): string {
  try {
    return new Intl.NumberFormat(idioma, { style: "currency", currency: moeda }).format(cents / 100);
  } catch {
    return `${(cents / 100).toFixed(2)} ${moeda}`;
  }
}

const produtoCriar = capacidade({
  nome: "produto_criar",
  descricao:
    "Propõe CADASTRAR produtos ou serviços no catálogo (tela Produtos), até 5 por cartão: `codigo`, `nome`, `preco_cents` (em centavos) e, se a pessoa disse, `descricao` e `categoria`. Só com o que a pessoa informou: nunca invente preço nem código (sem código, sugira um curto e diga qual). Serviço: `controla_estoque` falso. Os agentes só citam preço que está no catálogo. Desfazer: produto_arquivar. Só gerente.",
  nivel: "sensivel",
  papelMinimo: "manager",
  rotaDaTela: { caminho: "/api/v1/products", metodo: "POST" },
  entrada: z.object({ produtos: z.array(produtoDaEntrada).min(1).max(MAXIMO_DE_PRODUTOS) }),
  temInverso: { capacidade: "produto_arquivar" },
  teste: TESTE_DOS_CARTOES_REFORCADOS,
  origem: { tipo: "tela", handler: "app/api/v1/products/route.ts#POST" },
  preparar: async ({ produtos }, ctx) => {
    const t = tr(ctx);
    const codigos = produtos.map((p) => p.codigo);
    if (new Set(codigos).size !== codigos.length) throw new Error("codigo_repetido_no_cartao");
    const { data: existentes } = await ctx.db.from("catalog_products").select("codigo").eq("organization_id", ctx.orgId).in("codigo", codigos);
    const repetidos = ((existentes ?? []) as { codigo: string }[]).map((p) => p.codigo);
    if (repetidos.length) throw new Error(`codigo_ja_existe: ${repetidos.join(", ")}`);
    const moeda = await moedaDaOrganizacao(ctx.db, ctx.orgId);
    return {
      resumo: [
        t("Cadastrar no catálogo (tela Produtos):"),
        ...produtos.map((p) => `- ${p.nome} (${p.codigo}): ${preco(p.preco_cents, moeda, ctx.idioma)}`),
        t("Os agentes passam a poder citar estes preços. Para desfazer, peça ao Vix para arquivar."),
        t(PALAVRA),
      ].join("\n"),
      itens: produtos.map((p) => ({ id: p.codigo, rotulo: p.nome })),
    };
  },
  executar: async ({ produtos }, ctx) => {
    const moeda = await moedaDaOrganizacao(ctx.db, ctx.orgId);
    const criados: { id: string; nome: string }[] = [];
    const recusados: { codigo: string; aviso: string }[] = [];
    for (const p of produtos) {
      // Pelo MESMO schema da rota (defaults e tetos); sem foto e sem capacidade.
      const campos = produtoCreateSchema.parse({ ...p, controla_estoque: p.controla_estoque ?? false });
      const { data, error } = await ctx.db
        .from("catalog_products")
        .insert({ ...campos, moeda, organization_id: ctx.orgId, origem: "manual" })
        .select(COLUNAS_DO_PRODUTO)
        .single();
      if (error) {
        recusados.push({ codigo: p.codigo, aviso: traduzir(error.code === "23505" ? "Já existe um produto com esse código." : "Erro ao salvar o produto.", ctx.idioma) });
        continue;
      }
      const id = (data as unknown as { id: string }).id;
      criados.push({ id, nome: p.nome });
      await audit({
        organizationId: ctx.orgId,
        actorUserId: ctx.userId,
        action: "catalog_product.created",
        resourceType: "catalog_products",
        resourceId: id,
        requestId: ctx.requestId,
        metadata: { via: "assistente" },
      });
    }
    return {
      criados,
      ...(recusados.length ? { recusados } : {}),
      ...(criados.length ? { desfazer: { capacidade: "produto_arquivar", entrada: { produto_ids: criados.map((c) => c.id) } } } : {}),
    };
  },
});

const produtoArquivar = capacidade({
  nome: "produto_arquivar",
  descricao:
    "Propõe ARQUIVAR produtos do catálogo (`produto_ids`, até 5): saem da oferta dos agentes, nada é apagado (reativar é pela tela Produtos). É o desfazer de produto_criar. Só gerente.",
  nivel: "sensivel",
  papelMinimo: "manager",
  rotaDaTela: { caminho: "/api/v1/products/[id]", metodo: "PATCH" },
  entrada: z.object({ produto_ids: z.array(z.string().uuid()).min(1).max(MAXIMO_DE_PRODUTOS) }),
  temInverso: { parcial: "reativar o produto é pela tela Produtos" },
  teste: TESTE_DOS_CARTOES_REFORCADOS,
  origem: { tipo: "tela", handler: "app/api/v1/products/[id]/route.ts#PATCH" },
  preparar: async ({ produto_ids }, ctx) => {
    const t = tr(ctx);
    const { data } = await ctx.db.from("catalog_products").select("id, nome, ativo").eq("organization_id", ctx.orgId).in("id", produto_ids);
    const achados = (data ?? []) as { id: string; nome: string; ativo: boolean }[];
    if (achados.length !== new Set(produto_ids).size) throw new Error("produto_inexistente");
    return {
      resumo: [t("Arquivar no catálogo (os agentes deixam de oferecer; nada é apagado):"), ...achados.map((p) => `- ${p.nome}`), t(PALAVRA)].join("\n"),
      itens: achados.map((p) => ({ id: p.id, rotulo: p.nome })),
    };
  },
  executar: async ({ produto_ids }, ctx) => {
    const { data, error } = await ctx.db
      .from("catalog_products")
      .update({ ativo: false })
      .eq("organization_id", ctx.orgId)
      .in("id", produto_ids)
      .select("id");
    if (error) return { arquivados: 0, aviso: traduzir("Erro ao salvar o produto.", ctx.idioma) };
    const ids = ((data ?? []) as { id: string }[]).map((p) => p.id);
    for (const id of ids) {
      await audit({
        organizationId: ctx.orgId,
        actorUserId: ctx.userId,
        action: "catalog_product.updated",
        resourceType: "catalog_products",
        resourceId: id,
        requestId: ctx.requestId,
        metadata: { ativo: false, via: "assistente" },
      });
    }
    return { arquivados: ids.length };
  },
});

// ───────────────────────── Propostas ─────────────────────────

interface ConfigDePropostas {
  enabled: boolean;
  default_valid_days: number;
  default_conditions: string | null;
}

/** Lê a configuração de Propostas da empresa (o mesmo default da rota da tela). */
async function lerPropostas(ctx: ContextoDoAssistente): Promise<ConfigDePropostas & Record<string, unknown>> {
  const { data } = await ctx.db.from("organizations").select("settings").eq("id", ctx.orgId).single();
  const gravadas = (data?.settings as Record<string, unknown> | null)?.proposals as Record<string, unknown> | null;
  return { enabled: false, default_valid_days: 15, default_conditions: null, ...(gravadas ?? {}) } as ConfigDePropostas & Record<string, unknown>;
}

/** O módulo da empresa (a linha da empresa vence; a instalação é o teto), como a rota da tela. */
async function moduloDePropostasLigado(ctx: ContextoDoAssistente): Promise<boolean> {
  return moduloLigado(dependencias.admin(), "propostas", ctx.orgId);
}

/**
 * A escrita em `organizations` recebe o cliente de serviço TIPADO pela fábrica
 * (`ReturnType<typeof createAdminClient>`): é a prova de origem que a cerca
 * `tests/unit/escrita-em-organizations-usa-cliente-admin.test.ts` lê. O filtro
 * de tenant (`.eq("id", orgId)`) é responsabilidade desta função.
 */
async function mesclarPropostasNoSettings(
  admin: ReturnType<typeof createAdminClient>,
  orgId: string,
  enabled: boolean,
): Promise<void> {
  const { data: atual } = await admin.from("organizations").select("settings").eq("id", orgId).single();
  const settings = (atual?.settings as Record<string, unknown> | null) ?? {};
  const propostas = (settings.proposals as Record<string, unknown> | null) ?? { default_valid_days: 15, default_conditions: null };
  const { error } = await admin
    .from("organizations")
    .update({ settings: { ...settings, proposals: { ...propostas, enabled } } })
    .eq("id", orgId);
  if (error) throw new Error("falha_ao_gravar_propostas");
}

async function gravarPropostas(ctx: ContextoDoAssistente, enabled: boolean): Promise<void> {
  // A MESMA escrita da rota da tela: mescla só `proposals.enabled` no settings, com a chave de serviço.
  await mesclarPropostasNoSettings(dependencias.admin(), ctx.orgId, enabled);
  void audit({
    action: "proposals.config_changed",
    actorUserId: ctx.userId,
    organizationId: ctx.orgId,
    resourceType: "organization",
    resourceId: ctx.orgId,
    requestId: ctx.requestId,
    metadata: { proposals: { enabled }, via: "assistente" },
  });
}

const propostasEstado = capacidade({
  nome: "propostas_estado",
  descricao: "Lê se o módulo Propostas está ligado nesta empresa (e a validade padrão das propostas). Leia antes de propor ligar ou desligar.",
  nivel: "ler",
  papelMinimo: "viewer",
  modulo: "propostas",
  rotaDaTela: { caminho: "/api/v1/settings/proposals", metodo: "GET" },
  entrada: z.object({}),
  temInverso: "nao_se_aplica",
  teste: TESTE_DOS_CARTOES_REFORCADOS,
  origem: { tipo: "tela", handler: "app/api/v1/settings/proposals/route.ts#GET" },
  executar: async (_e, ctx) => {
    if (!(await moduloDePropostasLigado(ctx))) return { disponivel: false };
    const p = await lerPropostas(ctx);
    return { disponivel: true, ligado: p.enabled === true, validade_padrao_dias: p.default_valid_days };
  },
});

function capacidadeDePropostas(ligar: boolean) {
  return capacidade({
    nome: ligar ? "propostas_ligar" : "propostas_desligar",
    descricao: ligar
      ? "Propõe LIGAR o módulo Propostas desta empresa (tela Configurações › Propostas): a equipe e os agentes passam a poder montar propostas. Ligar NÃO envia proposta a ninguém. Desfazer: propostas_desligar. Só gerente."
      : "Propõe DESLIGAR o módulo Propostas desta empresa; as propostas já feitas ficam. É o desfazer de propostas_ligar. Só gerente.",
    nivel: "sensivel",
    papelMinimo: "manager",
    modulo: "propostas",
    rotaDaTela: { caminho: "/api/v1/settings/proposals", metodo: "PATCH" },
    entrada: z.object({}),
    temInverso: { capacidade: ligar ? "propostas_desligar" : "propostas_ligar" },
    teste: TESTE_DOS_CARTOES_REFORCADOS,
    origem: { tipo: "tela", handler: "app/api/v1/settings/proposals/route.ts#PATCH" },
    preparar: async (_e, ctx) => {
      const t = tr(ctx);
      if (!(await moduloDePropostasLigado(ctx))) throw new Error("modulo_propostas_indisponivel");
      const p = await lerPropostas(ctx);
      if ((p.enabled === true) === ligar) throw new Error(ligar ? "propostas_ja_ligadas" : "propostas_ja_desligadas");
      return {
        resumo: [
          ligar
            ? t("Ligar Propostas: a equipe e os agentes passam a poder montar propostas. Nenhuma proposta é enviada agora.")
            : t("Desligar Propostas: ninguém monta proposta nova; as que já existem ficam."),
          ligar ? t("Para desfazer, peça ao Vix para desligar Propostas.") : t("Para desfazer, peça ao Vix para ligar Propostas."),
          t(PALAVRA),
        ].join("\n"),
        itens: [{ id: ctx.orgId, rotulo: t("Propostas") }],
      };
    },
    executar: async (_e, ctx) => {
      if (!(await moduloDePropostasLigado(ctx))) return { feito: false, aviso: traduzir("Propostas não está disponível nesta empresa.", ctx.idioma) };
      await gravarPropostas(ctx, ligar);
      return { ligado: ligar, desfazer: { capacidade: ligar ? "propostas_desligar" : "propostas_ligar", entrada: {} } };
    },
  });
}

export const CARTOES_REFORCADOS: readonly Capacidade[] = [
  automacaoLigar,
  automacaoDesligar,
  equipeAtivarParaTodos,
  equipePausar,
  agenteVoltarVersao,
  modeloProntoInstalar,
  produtoCriar,
  produtoArquivar,
  propostasEstado,
  capacidadeDePropostas(true),
  capacidadeDePropostas(false),
];
