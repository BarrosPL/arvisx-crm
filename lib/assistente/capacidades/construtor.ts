/**
 * O VIX CONSTRUTOR: duas escritas para ajudar a pessoa a montar o CRM dela.
 *
 *  - `etapa_criar`: uma etapa nova no fim de um funil (a tela de etapas do funil);
 *  - `modelo_de_mensagem_criar`: uma resposta pronta, só o TEXTO guardado (a tela de Respostas rápidas).
 *
 * Nenhuma fala com cliente final: modelo de mensagem é texto guardado, não enviado. As duas
 * executam pelo mesmo código da tela, com a PESSOA logada como ator e o cliente de sessão (a RLS
 * vale). O modelo só consegue PROPOR; quem executa é o clique no cartão (`confirmar.ts`).
 *
 * Fora desta onda, de propósito: instalar a Equipe pronta (mexe em agentes e canal, é o fluxo
 * guiado da própria tela), importar planilha (o arquivo não passa pelo chat) e gravar
 * conhecimento do agente (a rota da tela usa a chave de serviço; entra quando virar serviço
 * com o cliente de sessão).
 */
import { z } from "zod";

import { audit } from "@/lib/audit";
import { validarNomeDeEtapa } from "@/lib/leads/stage-editing";
import { criarEtapa, lerFunil } from "@/lib/leads/stage-operations";
import { posicaoEntre } from "@/lib/templates/ordem";

import { capacidade, RANK_DO_PAPEL, type Capacidade } from "../tipos";

export const TESTE_DO_CONSTRUTOR = "tests/invariants/assistente-escritas-so-no-clique.test.ts";

const entradaDaEtapa = z.object({
  funil_id: z.string().uuid(),
  nome: z.string().trim().min(1).max(80),
  duracao_horas: z.number().int().min(1).max(8760).optional(),
});

/** Criar uma etapa no fim do funil. Inverso: arquivar a etapa pela tela do funil. */
const etapaCriar = capacidade({
  nome: "etapa_criar",
  descricao:
    "Propõe criar UMA etapa nova no fim de um funil (`funil_id` vem de `crm_list_pipelines`). O nome é o que aparece no topo da coluna do quadro. `duracao_horas` é opcional: quanto tempo um negócio pode ficar parado ali antes de aparecer como esfriando. Nada é criado até o usuário confirmar no cartão. Para várias etapas, proponha um cartão por etapa.",
  nivel: "escrever",
  papelMinimo: "manager",
  rotaDaTela: { caminho: "/api/v1/pipelines", metodo: "POST" },
  entrada: entradaDaEtapa,
  temInverso: { parcial: "a etapa é arquivada pela tela do funil; não há capacidade de arquivar no Vix" },
  teste: TESTE_DO_CONSTRUTOR,
  origem: { tipo: "tela", handler: "lib/leads/stage-operations.ts#criarEtapa" },
  preparar: async ({ funil_id, nome }, ctx) => {
    // Lê pelo caminho da tela: funil de outra empresa não aparece, e o cartão não nasce.
    const etapas = await lerFunil(ctx.db, ctx.orgId, funil_id);
    if (etapas === null) throw new Error("funil_inexistente");
    const veredito = validarNomeDeEtapa(nome.trim(), etapas, null);
    if (!veredito.ok) throw new Error(veredito.erro);
    return {
      resumo: `Criar a etapa "${nome.trim()}" no fim do funil`,
      itens: [{ id: funil_id, rotulo: nome.trim() }],
    };
  },
  executar: async ({ funil_id, nome, duracao_horas }, ctx) => {
    const { funil } = await criarEtapa(
      {
        supabase: ctx.db,
        organizationId: ctx.orgId,
        actor: { type: "user", id: ctx.userId, role: ctx.papel },
        requestId: ctx.requestId,
      },
      { pipelineId: funil_id, nome, ...(duracao_horas !== undefined ? { expected_duration_hours: duracao_horas } : {}) },
    );
    return { criada: true, etapas_no_funil: funil.etapas.length };
  },
});

const entradaDoModelo = z.object({
  titulo: z.string().trim().min(1).max(80),
  mensagem: z.string().trim().min(1).max(4096),
  atalho: z.string().trim().min(1).max(40).optional(),
  /** Compartilhado com a equipe toda. Só gerente para cima; sem isso o modelo é pessoal. */
  compartilhado: z.boolean().optional(),
});

const COLUNAS_DO_MODELO = "id";

/** Criar uma resposta pronta. Inverso: apagar pela tela de Respostas rápidas. */
const modeloDeMensagemCriar = capacidade({
  nome: "modelo_de_mensagem_criar",
  descricao:
    "Propõe guardar uma resposta pronta (modelo de mensagem) com `titulo`, `mensagem` e, se quiser, um `atalho` para digitar no atendimento. É só texto guardado: NENHUMA mensagem é enviada a ninguém. Por padrão é pessoal da pessoa; `compartilhado: true` deixa para a equipe toda e exige gerente. Nada é criado até o usuário confirmar no cartão.",
  nivel: "escrever",
  papelMinimo: "agent",
  rotaDaTela: { caminho: "/api/v1/message-templates", metodo: "POST" },
  entrada: entradaDoModelo,
  temInverso: { parcial: "a resposta é apagada pela tela de Respostas rápidas; não há capacidade de apagar no Vix" },
  teste: TESTE_DO_CONSTRUTOR,
  origem: { tipo: "tela", handler: "app/api/v1/message-templates/route.ts#POST" },
  preparar: async ({ titulo, compartilhado }, ctx) => {
    if (compartilhado && RANK_DO_PAPEL[ctx.papel] < RANK_DO_PAPEL.manager) {
      throw new Error("so_gerente_compartilha");
    }
    return {
      resumo: `Guardar a resposta pronta "${titulo}" (${compartilhado ? "para a equipe toda" : "só sua"})`,
      itens: [{ id: "modelo", rotulo: titulo }],
    };
  },
  executar: async ({ titulo, mensagem, atalho, compartilhado }, ctx) => {
    if (compartilhado && RANK_DO_PAPEL[ctx.papel] < RANK_DO_PAPEL.manager) {
      throw new Error("so_gerente_compartilha");
    }
    // A resposta nova nasce no TOPO da lista, como pela tela (a ordem é a que a pessoa escolhe).
    const { data: primeira, error: erroPrimeira } = await ctx.db
      .from("message_templates")
      .select("ordem")
      .eq("organization_id", ctx.orgId)
      .order("ordem", { ascending: true })
      .limit(1)
      .maybeSingle();
    if (erroPrimeira) throw new Error("falha_ao_ler_a_ordem");
    const menor = (primeira as { ordem: number } | null)?.ordem ?? null;
    const ordem = posicaoEntre(null, menor);

    const { data, error } = await ctx.db
      .from("message_templates")
      .insert({
        organization_id: ctx.orgId,
        owner_user_id: compartilhado ? null : ctx.userId,
        title: titulo,
        body: mensagem,
        shortcut: atalho ?? null,
        grupo_id: null,
        midias: [],
        created_by_user_id: ctx.userId,
        ordem,
      })
      .select(COLUNAS_DO_MODELO)
      .single();
    if (error || !data) throw new Error("falha_ao_criar_o_modelo");

    void audit({
      action: "template.created",
      actorUserId: ctx.userId,
      organizationId: ctx.orgId,
      resourceType: "message_template",
      resourceId: (data as { id: string }).id,
      requestId: ctx.requestId,
      metadata: { shared: compartilhado === true, title: titulo, via: "vix" },
    });
    return { criado: true, compartilhado: compartilhado === true };
  },
});

export const ESCRITAS_DO_CONSTRUTOR: readonly Capacidade[] = [etapaCriar, modeloDeMensagemCriar];
