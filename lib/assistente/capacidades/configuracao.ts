/**
 * O VIX CONFIGURA FUNIL, RESPOSTAS RÁPIDAS E ETIQUETAS (onda 1, C3 da análise
 * de 21/12/2026).
 *
 *  - `funil_criar` / `funil_alterar`: criar um funil (nasce com as etapas
 *    iniciais, como pela tela), renomear e mudar a ordem na lista;
 *  - `etapa_alterar`: renomear uma etapa e mudar a ordem das colunas;
 *  - `resposta_rapida_editar`: título, texto e atalho de uma resposta pronta;
 *  - `etiqueta_criar` / `etiqueta_renomear`: o vocabulário de etiquetas.
 *
 * Nenhuma alcança o cliente final: resposta rápida é texto guardado, não
 * enviado; renomear etiqueta troca o nome nas linhas e nas regras na mesma
 * transação, sem disparar automação. Todas executam pelo MESMO código da tela
 * (`lib/pipelines/operacoes-do-funil.ts`, `lib/leads/stage-operations.ts`,
 * `lib/templates/alterar-template.ts`, `lib/tags/operar-vocabulario.ts`), com a
 * pessoa logada como autora e o cliente de SESSÃO (a RLS e as funções do banco
 * valem). O modelo só PROPÕE; quem executa é o clique no cartão.
 */
import { z } from "zod";

import { lerFunis } from "@/app/api/v1/pipelines/_funis";
import { ApiError } from "@/lib/api/types";
import { mfaEmDivida } from "@/lib/auth/server";
import { traduzir } from "@/lib/i18n/dicionario";
import { validarNomeDeEtapa } from "@/lib/leads/stage-editing";
import { atualizarEtapa, lerFunil } from "@/lib/leads/stage-operations";
import { alterarFunil, criarFunil } from "@/lib/pipelines/operacoes-do-funil";
import { validarNomeDeFunil } from "@/lib/pipelines/pipeline-editing";
import { tagsPageResultSchema } from "@/lib/schemas/tags";
import { NOME_DO_TOM, PALETA_DE_ETIQUETAS } from "@/lib/tags/cor-da-etiqueta";
import { operarVocabularioDeTags } from "@/lib/tags/operar-vocabulario";
import { alterarTemplate } from "@/lib/templates/alterar-template";

import { capacidade, RANK_DO_PAPEL, type Capacidade, type ContextoDoAssistente } from "../tipos";

export const TESTE_DA_CONFIGURACAO = "tests/unit/assistente-configuracao.test.ts";

const tr = (ctx: ContextoDoAssistente) => (s: string) => traduzir(s, ctx.idioma);
const quemNoFunil = (ctx: ContextoDoAssistente) => ({
  organizationId: ctx.orgId,
  actorUserId: ctx.userId,
  apiTokenId: null,
  requestId: ctx.requestId,
  t: tr(ctx),
});

/** A ordem de uma lista em texto: "A, B, C". */
const ordem = (nomes: string[]) => nomes.join(", ");

/** Onde o item cai na lista: o vizinho de cima (`null` = primeiro). */
function moverNaLista<T extends { id: string }>(lista: T[], id: string, depoisDe: string | null): T[] {
  const alvo = lista.find((x) => x.id === id);
  if (!alvo) return lista;
  const sem = lista.filter((x) => x.id !== id);
  const i = depoisDe === null ? 0 : sem.findIndex((x) => x.id === depoisDe) + 1;
  if (depoisDe !== null && i === 0) throw new Error("vizinho_inexistente");
  return [...sem.slice(0, i), alvo, ...sem.slice(i)];
}

// ───────────────────────── funil ─────────────────────────

const funilCriar = capacidade({
  nome: "funil_criar",
  descricao:
    "Propõe criar um FUNIL novo (mais um quadro de vendas, ao lado dos que já existem), com `nome` e uma `descricao` opcional. Ele nasce com as etapas iniciais padrão, no fim da lista, como pela tela Funis; depois dá para renomear e criar etapas. Para trocar as etapas do funil principal a partir do jeito de vender da pessoa, use funil_montar. Nada é criado até a pessoa confirmar. Só gerente.",
  nivel: "escrever",
  papelMinimo: "manager",
  rotaDaTela: { caminho: "/api/v1/pipelines", metodo: "POST" },
  entrada: z.object({ nome: z.string().trim().min(1).max(80), descricao: z.string().trim().max(280).optional() }),
  temInverso: { parcial: "o funil é arquivado pela tela Funis; não há capacidade de arquivar no Vix" },
  teste: TESTE_DA_CONFIGURACAO,
  origem: { tipo: "tela", handler: "lib/pipelines/operacoes-do-funil.ts#criarFunil" },
  preparar: async ({ nome, descricao }, ctx) => {
    const t = tr(ctx);
    const funis = await lerFunis(ctx.db, ctx.orgId);
    const veredito = validarNomeDeFunil(nome, funis, null);
    if (!veredito.ok) throw new Error(veredito.erro);
    return {
      resumo: [
        `${t("Criar o funil")} “${nome}”${descricao ? ` (${descricao})` : ""}.`,
        t("Ele nasce com as etapas iniciais padrão e entra no fim da lista de funis."),
      ].join("\n"),
      itens: [{ id: "funil", rotulo: nome }],
    };
  },
  executar: async ({ nome, descricao }, ctx) => {
    const r = await criarFunil(ctx.db, quemNoFunil(ctx), { name: nome, description: descricao ?? null });
    if (!r.ok) return { criado: false, aviso: r.message };
    return { criado: true, nome };
  },
});

const funilAlterar = capacidade({
  nome: "funil_alterar",
  descricao:
    "Propõe RENOMEAR um funil e/ou mudar a ORDEM dele na lista (`funil_id` vem de crm_list_pipelines). `nome` é o nome novo; `depois_de_funil_id` é o funil que fica logo acima dele (null = primeiro da lista). Mande só o que muda. Não arquiva, não exclui e não troca o funil padrão: isso é pela tela Funis. Nada muda até a pessoa confirmar. Só gerente.",
  nivel: "escrever",
  papelMinimo: "manager",
  rotaDaTela: { caminho: "/api/v1/pipelines/[id]", metodo: "PATCH" },
  entrada: z.object({
    funil_id: z.string().uuid(),
    nome: z.string().trim().min(1).max(80).optional(),
    depois_de_funil_id: z.string().uuid().nullable().optional(),
  }),
  temInverso: { capacidade: "funil_alterar" },
  teste: TESTE_DA_CONFIGURACAO,
  origem: { tipo: "tela", handler: "lib/pipelines/operacoes-do-funil.ts#alterarFunil" },
  preparar: async (e, ctx) => {
    const t = tr(ctx);
    const funis = await lerFunis(ctx.db, ctx.orgId);
    const alvo = funis.find((f) => f.id === e.funil_id && !f.is_archived);
    if (!alvo) throw new Error("funil_inexistente");
    const linhas: string[] = [];
    if (e.nome !== undefined && e.nome !== alvo.name) {
      const veredito = validarNomeDeFunil(e.nome, funis, alvo.id);
      if (!veredito.ok) throw new Error(veredito.erro);
      linhas.push(`- ${t("Nome")}: ${alvo.name} → ${e.nome}`);
    }
    if (e.depois_de_funil_id !== undefined) {
      const ativos = funis.filter((f) => !f.is_archived);
      const depois = moverNaLista(ativos, alvo.id, e.depois_de_funil_id);
      const antes = ordem(ativos.map((f) => f.name));
      const novo = ordem(depois.map((f) => (f.id === alvo.id && e.nome ? e.nome : f.name)));
      if (antes !== novo) linhas.push(`- ${t("Ordem")}: ${antes} → ${novo}`);
    }
    if (linhas.length === 0) throw new Error("nada_a_alterar");
    return { resumo: [`${t("Alterar o funil")} “${alvo.name}”:`, ...linhas].join("\n"), itens: [{ id: alvo.id, rotulo: alvo.name }] };
  },
  executar: async (e, ctx) => {
    const r = await alterarFunil(ctx.db, quemNoFunil(ctx), e.funil_id, {
      ...(e.nome !== undefined ? { name: e.nome } : {}),
      ...(e.depois_de_funil_id !== undefined ? { depois_de: e.depois_de_funil_id } : {}),
    });
    if (!r.ok) return { alterado: false, aviso: r.message };
    return { alterado: true };
  },
});

// ───────────────────────── etapa ─────────────────────────

const etapaAlterar = capacidade({
  nome: "etapa_alterar",
  descricao:
    "Propõe RENOMEAR uma etapa do funil e/ou mudar a ORDEM das colunas (`funil_id` de crm_list_pipelines, `etapa_id` de crm_list_stages). `nome` é o nome novo (o topo da coluna no quadro); `depois_de_etapa_id` é a etapa que fica logo à esquerda (null = primeira coluna). Mande só o que muda. Os negócios continuam na mesma etapa. Não arquiva nem muda ganho/perda: isso é pela tela do funil. Nada muda até a pessoa confirmar. Só gerente.",
  nivel: "escrever",
  papelMinimo: "manager",
  rotaDaTela: { caminho: "/api/v1/pipelines/[id]/stages/[stage_id]", metodo: "PATCH" },
  entrada: z.object({
    funil_id: z.string().uuid(),
    etapa_id: z.string().uuid(),
    nome: z.string().trim().min(1).max(80).optional(),
    depois_de_etapa_id: z.string().uuid().nullable().optional(),
  }),
  temInverso: { capacidade: "etapa_alterar" },
  teste: TESTE_DA_CONFIGURACAO,
  origem: { tipo: "tela", handler: "lib/leads/stage-operations.ts#atualizarEtapa" },
  preparar: async (e, ctx) => {
    const t = tr(ctx);
    const etapas = await lerFunil(ctx.db, ctx.orgId, e.funil_id);
    if (etapas === null) throw new Error("funil_inexistente");
    const vivas = etapas.filter((x) => !x.is_archived);
    const alvo = vivas.find((x) => x.id === e.etapa_id);
    if (!alvo) throw new Error("etapa_inexistente");
    const linhas: string[] = [];
    if (e.nome !== undefined && e.nome !== alvo.name) {
      const veredito = validarNomeDeEtapa(e.nome, etapas, alvo.id);
      if (!veredito.ok) throw new Error(veredito.erro);
      linhas.push(`- ${t("Nome")}: ${alvo.name} → ${e.nome}`);
    }
    if (e.depois_de_etapa_id !== undefined) {
      const depois = moverNaLista(vivas, alvo.id, e.depois_de_etapa_id);
      const antes = ordem(vivas.map((x) => x.name));
      const novo = ordem(depois.map((x) => (x.id === alvo.id && e.nome ? e.nome : x.name)));
      if (antes !== novo) linhas.push(`- ${t("Ordem das colunas")}: ${antes} → ${novo}`);
    }
    if (linhas.length === 0) throw new Error("nada_a_alterar");
    linhas.push(t("Os negócios continuam na mesma etapa."));
    return { resumo: [`${t("Alterar a etapa")} “${alvo.name}”:`, ...linhas].join("\n"), itens: [{ id: alvo.id, rotulo: alvo.name }] };
  },
  executar: async (e, ctx) => {
    try {
      await atualizarEtapa(
        { supabase: ctx.db, organizationId: ctx.orgId, actor: { type: "user", id: ctx.userId, role: ctx.papel }, requestId: ctx.requestId },
        {
          pipelineId: e.funil_id,
          stageId: e.etapa_id,
          pedido: {
            ...(e.nome !== undefined ? { name: e.nome } : {}),
            ...(e.depois_de_etapa_id !== undefined ? { depois_de: e.depois_de_etapa_id } : {}),
          },
        },
      );
    } catch (erro) {
      // A recusa da tela (nome repetido, etapa arquivada, vizinho que sumiu) vira aviso; o resto sobe.
      if (erro instanceof ApiError && erro.status < 500) return { alterada: false, aviso: erro.message };
      throw erro;
    }
    return { alterada: true };
  },
});

// ───────────────────────── resposta rápida ─────────────────────────

interface RespostaAtual {
  id: string;
  title: string;
  body: string;
  shortcut: string | null;
  owner_user_id: string | null;
}

const TRECHO = 300;
const trecho = (s: string) => (s.length > TRECHO ? `${s.slice(0, TRECHO)}…` : s);

async function respostaAtual(id: string, ctx: ContextoDoAssistente): Promise<RespostaAtual> {
  const { data, error } = await ctx.db
    .from("message_templates")
    .select("id, title, body, shortcut, owner_user_id")
    .eq("organization_id", ctx.orgId)
    .eq("id", id)
    .maybeSingle();
  if (error) throw new Error("falha_ao_ler_a_resposta");
  if (!data) throw new Error("resposta_inexistente");
  const r = data as RespostaAtual;
  // A régua da tela (RLS `message_templates_write`): a pessoal só a dona edita;
  // a compartilhada, gerente para cima.
  const gerente = RANK_DO_PAPEL[ctx.papel] >= RANK_DO_PAPEL.manager;
  if (r.owner_user_id === null && !gerente) throw new Error("so_gerente_altera_resposta_da_equipe");
  if (r.owner_user_id !== null && r.owner_user_id !== ctx.userId) throw new Error("resposta_de_outra_pessoa");
  return r;
}

const respostaRapidaEditar = capacidade({
  nome: "resposta_rapida_editar",
  descricao:
    "Propõe ALTERAR uma resposta rápida (resposta pronta) existente: `titulo`, `mensagem` (o texto guardado) e `atalho` (null tira o atalho). Mande só o que muda. É só texto guardado: NENHUMA mensagem é enviada a ninguém. A pessoal só a dona altera; a da equipe, só gerente. O cartão mostra antes e depois. Nada muda até a pessoa confirmar.",
  nivel: "escrever",
  // O texto novo pode ter até 4096 caracteres; o teto padrão do turno o cortaria.
  saidaMaxima: 1500,
  papelMinimo: "agent",
  rotaDaTela: { caminho: "/api/v1/message-templates/[id]", metodo: "PATCH" },
  entrada: z.object({
    resposta_id: z.string().uuid(),
    titulo: z.string().trim().min(1).max(80).optional(),
    mensagem: z.string().trim().min(1).max(4096).optional(),
    atalho: z.string().trim().min(1).max(40).nullable().optional(),
  }),
  temInverso: { capacidade: "resposta_rapida_editar" },
  teste: TESTE_DA_CONFIGURACAO,
  origem: { tipo: "tela", handler: "lib/templates/alterar-template.ts#alterarTemplate" },
  preparar: async (e, ctx) => {
    const t = tr(ctx);
    const atual = await respostaAtual(e.resposta_id, ctx);
    const linhas: string[] = [];
    if (e.titulo !== undefined && e.titulo !== atual.title) linhas.push(`- ${t("Título")}: ${atual.title} → ${e.titulo}`);
    if (e.atalho !== undefined && e.atalho !== atual.shortcut) linhas.push(`- ${t("Atalho")}: ${atual.shortcut ?? "—"} → ${e.atalho ?? "—"}`);
    if (e.mensagem !== undefined && e.mensagem !== atual.body) {
      linhas.push(`- ${t("Texto antes")}: “${trecho(atual.body)}”`, `- ${t("Texto depois")}: “${trecho(e.mensagem)}”`);
    }
    if (linhas.length === 0) throw new Error("nada_a_alterar");
    linhas.push(t("É só o texto guardado: nada é enviado a ninguém."));
    return { resumo: [`${t("Alterar a resposta rápida")} “${atual.title}”:`, ...linhas].join("\n"), itens: [{ id: atual.id, rotulo: atual.title }] };
  },
  executar: async (e, ctx) => {
    await respostaAtual(e.resposta_id, ctx);
    const r = await alterarTemplate(
      ctx.db,
      { organizationId: ctx.orgId, autor: ctx.userId, apiTokenId: null, viaToken: false, requestId: ctx.requestId, t: tr(ctx) },
      e.resposta_id,
      {
        ...(e.titulo !== undefined ? { title: e.titulo } : {}),
        ...(e.mensagem !== undefined ? { body: e.mensagem } : {}),
        ...(e.atalho !== undefined ? { shortcut: e.atalho } : {}),
      },
    );
    if (!r.ok) return { alterada: false, aviso: r.message };
    return { alterada: true };
  },
});

// ───────────────────────── etiquetas ─────────────────────────

/** As cores da paleta da tela, pelo nome que a pessoa lê. */
const COR_POR_NOME: Record<string, string> = Object.fromEntries(
  PALETA_DE_ETIQUETAS.map((hex) => [
    (NOME_DO_TOM[hex] ?? hex)
      .normalize("NFD")
      .replace(/[̀-ͯ]/g, "")
      .toLowerCase()
      .replace(/[^a-z]+/g, "_"),
    hex,
  ]),
);
const NOMES_DAS_CORES = Object.keys(COR_POR_NOME) as [string, ...string[]];
const COR_PADRAO = "cinza";

/** A etiqueta já existe no vocabulário (curado, em uso ou nas regras)? A mesma leitura da tela. */
async function etiquetaExiste(nome: string, ctx: ContextoDoAssistente): Promise<boolean> {
  const { data, error } = await ctx.db.rpc("fn_vocabulario_de_tags_pagina", {
    p_org: ctx.orgId,
    p_busca: nome.trim(),
    p_offset: 0,
    p_limit: 200,
  });
  const pagina = tagsPageResultSchema.safeParse(data);
  if (error || !pagina.success) throw new Error("falha_ao_ler_as_etiquetas");
  const chave = nome.trim().toLowerCase();
  return pagina.data.items.some((l) => l.tag.trim().toLowerCase() === chave);
}

/** A rota da tela exige a verificação em duas etapas em dia; o Vix segue a mesma régua. */
async function conferirMfa(): Promise<void> {
  if (await mfaEmDivida()) throw new Error("confirme_a_verificacao_em_duas_etapas");
}

const etiquetaCriar = capacidade({
  nome: "etiqueta_criar",
  descricao:
    "Propõe CRIAR uma etiqueta no vocabulário da empresa (a lista de etiquetas da tela de Etiquetas), com `nome` e uma `cor` da paleta (amarelo, ambar, vermelho, verde_agua, azul, indigo, roxo ou cinza; sem cor, cinza). Só cria a etiqueta para a equipe usar: não marca nenhum contato nem negócio. Nada é criado até a pessoa confirmar. Só gerente.",
  nivel: "escrever",
  papelMinimo: "manager",
  rotaDaTela: { caminho: "/api/v1/tags/vocabulario", metodo: "POST" },
  entrada: z.object({ nome: z.string().trim().min(1).max(60), cor: z.enum(NOMES_DAS_CORES).optional() }),
  temInverso: { parcial: "a etiqueta é excluída pela tela de Etiquetas; não há capacidade de excluir no Vix" },
  teste: TESTE_DA_CONFIGURACAO,
  origem: { tipo: "tela", handler: "lib/tags/operar-vocabulario.ts#operarVocabularioDeTags" },
  preparar: async ({ nome, cor }, ctx) => {
    const t = tr(ctx);
    if (await etiquetaExiste(nome, ctx)) throw new Error("etiqueta_ja_existe");
    const hex = COR_POR_NOME[cor ?? COR_PADRAO]!;
    return {
      resumo: [
        `${t("Criar a etiqueta")} “${nome}” (${t("cor")}: ${t(NOME_DO_TOM[hex] ?? hex)}).`,
        t("Nenhum contato ou negócio é marcado: ela só passa a aparecer na lista de etiquetas."),
      ].join("\n"),
      itens: [{ id: "etiqueta", rotulo: nome }],
    };
  },
  executar: async ({ nome, cor }, ctx) => {
    await conferirMfa();
    const r = await operarVocabularioDeTags(
      ctx.db,
      { organizationId: ctx.orgId, userId: ctx.userId, requestId: ctx.requestId },
      { acao: "definir_cor", tag: nome, cor: COR_POR_NOME[cor ?? COR_PADRAO]! },
    );
    if (!r.ok) return { criada: false, aviso: traduzir(r.message, ctx.idioma) };
    return { criada: true };
  },
});

const etiquetaRenomear = capacidade({
  nome: "etiqueta_renomear",
  descricao:
    "Propõe RENOMEAR uma etiqueta existente (`nome_atual` → `nome_novo`). Troca o nome em todos os contatos, negócios e conversas que a usam e nas regras automáticas que a citam, de uma vez. Não dispara automação. Se o nome novo já existe, isso é juntar duas etiquetas: oriente a fazer pela tela de Etiquetas. Nada muda até a pessoa confirmar. Só gerente.",
  nivel: "escrever",
  papelMinimo: "manager",
  rotaDaTela: { caminho: "/api/v1/tags/vocabulario", metodo: "POST" },
  entrada: z.object({ nome_atual: z.string().trim().min(1).max(60), nome_novo: z.string().trim().min(1).max(60) }),
  temInverso: { capacidade: "etiqueta_renomear" },
  teste: TESTE_DA_CONFIGURACAO,
  origem: { tipo: "tela", handler: "lib/tags/operar-vocabulario.ts#operarVocabularioDeTags" },
  preparar: async ({ nome_atual, nome_novo }, ctx) => {
    const t = tr(ctx);
    if (nome_atual.trim().toLowerCase() === nome_novo.trim().toLowerCase()) throw new Error("nada_a_alterar");
    if (!(await etiquetaExiste(nome_atual, ctx))) throw new Error("etiqueta_inexistente");
    if (await etiquetaExiste(nome_novo, ctx)) throw new Error("nome_novo_ja_existe_use_juntar_na_tela");
    return {
      resumo: [
        `${t("Renomear a etiqueta")} “${nome_atual}” → “${nome_novo}”.`,
        t("O nome muda em todos os contatos, negócios e conversas que a usam e nas regras automáticas que a citam."),
      ].join("\n"),
      itens: [{ id: nome_atual, rotulo: nome_atual }],
    };
  },
  executar: async ({ nome_atual, nome_novo }, ctx) => {
    await conferirMfa();
    const r = await operarVocabularioDeTags(
      ctx.db,
      { organizationId: ctx.orgId, userId: ctx.userId, requestId: ctx.requestId },
      { acao: "renomear", tag: nome_atual, destino: nome_novo },
    );
    if (!r.ok) return { renomeada: false, aviso: traduzir(r.message, ctx.idioma) };
    return { renomeada: true };
  },
});

export const ESCRITAS_DE_CONFIGURACAO: readonly Capacidade[] = [
  funilCriar,
  funilAlterar,
  etapaAlterar,
  respostaRapidaEditar,
  etiquetaCriar,
  etiquetaRenomear,
];
