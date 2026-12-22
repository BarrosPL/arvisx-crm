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
 * E uma terceira, que não constrói nada: `agente_testar` roda o TESTE do agente (a aba Teste da tela)
 * com uma mensagem de exemplo, sem WhatsApp. Não fala com ninguém, mas gasta o crédito de IA da
 * empresa, por isso passa pelo cartão e executa o mesmo código da aba (`executarTesteDaVersao`).
 *
 * Fora desta onda, de propósito: importar planilha (o arquivo não passa pelo chat) e gravar
 * conhecimento do agente (a rota da tela usa a chave de serviço; entra quando virar serviço
 * com o cliente de sessão).
 */
import { z } from "zod";

import { executarTesteDaVersao } from "@/lib/ai/agents/executar-teste-da-versao";
import { escolherVersoesDaTela } from "@/lib/ai/agents/versoes-da-tela";
import { temChaveDeEmbedding } from "@/lib/ai/embeddings/chave";
import { gravarFonteDeConhecimento } from "@/lib/ai/knowledge/gravar-fonte";
import { audit } from "@/lib/audit";
import { traduzir } from "@/lib/i18n/dicionario";
import { validarNomeDeEtapa } from "@/lib/leads/stage-editing";
import { criarEtapa, lerFunil } from "@/lib/leads/stage-operations";
import { posicaoEntre } from "@/lib/templates/ordem";

import { capacidade, RANK_DO_PAPEL, type Capacidade, type ContextoDoAssistente } from "../tipos";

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
  // Uma resposta pronta de até 4096 caracteres cabe aqui; o teto padrão do turno a cortaria.
  saidaMaxima: 1500,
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

const TAMANHO_DA_RESPOSTA_MOSTRADA = 1500;

const entradaDoTeste = z.object({
  agente_id: z.string().uuid(),
  mensagem: z.string().trim().min(1).max(1000),
});

interface AgenteParaTeste {
  nome: string;
  versaoId: string;
  rotuloDaVersao: string;
}

/**
 * A versão que a aba Teste usa (rascunho se houver, senão a publicada), lida com o cliente da
 * SESSÃO: agente de outra empresa, ou que a pessoa não enxerga, não aparece e o cartão não nasce.
 */
async function agenteParaTeste(agenteId: string, ctx: ContextoDoAssistente): Promise<AgenteParaTeste> {
  const { data: agente } = await ctx.db
    .from("ai_agents")
    .select("id, name, published_version_id")
    .eq("organization_id", ctx.orgId)
    .eq("id", agenteId)
    .is("archived_at", null)
    .maybeSingle();
  if (!agente) throw new Error("agente_inexistente");
  const { data: versoes, error } = await ctx.db
    .from("ai_agent_versions")
    .select("id, version_number, status")
    .eq("organization_id", ctx.orgId)
    .eq("agent_id", agenteId);
  if (error) throw new Error("falha_ao_ler_as_versoes");
  const { draft, published } = escolherVersoesDaTela(
    (versoes ?? []) as { id: string; version_number: number; status: string }[],
    (agente as { published_version_id: string | null }).published_version_id,
  );
  const alvo = draft ?? published;
  if (!alvo) throw new Error("agente_sem_versao");
  return {
    nome: (agente as { name: string }).name,
    versaoId: alvo.id,
    rotuloDaVersao: `v${alvo.version_number} ${draft ? "rascunho" : "publicada"}`,
  };
}

/** Testar um agente com uma mensagem de exemplo. Não altera o agente: só registra o teste no histórico dele. */
const agenteTestar = capacidade({
  nome: "agente_testar",
  descricao:
    "Propõe TESTAR um agente de IA com uma mensagem de exemplo, como a aba Teste do agente (`agente_id` vem de `configuracao_agentes`; `mensagem` é o que um cliente escreveria). Nada é enviado a ninguém e nenhum WhatsApp é usado, mas o teste gasta o crédito de IA da empresa e exige credencial válida. Só administrador. Nada roda até o usuário confirmar no cartão; depois, o cartão mostra a resposta do agente. Se a pessoa pedir para testar com um cliente real ou mandar mensagem de verdade, não é isto: explique que o teste é simulado.",
  nivel: "escrever",
  papelMinimo: "admin",
  rotaDaTela: { caminho: "/api/v1/ai/agents", metodo: "POST" },
  entrada: entradaDoTeste,
  temInverso: { parcial: "o teste fica no histórico de testes do agente, que não altera o agente; não há o que desfazer" },
  teste: TESTE_DO_CONSTRUTOR,
  origem: { tipo: "tela", handler: "lib/ai/agents/executar-teste-da-versao.ts#executarTesteDaVersao" },
  preparar: async ({ agente_id, mensagem }, ctx) => {
    const alvo = await agenteParaTeste(agente_id, ctx);
    return {
      resumo: `Testar o agente "${alvo.nome}" (${alvo.rotuloDaVersao}) com a mensagem: "${mensagem}". Nada é enviado a ninguém; o teste usa o crédito de IA da empresa.`,
      itens: [{ id: agente_id, rotulo: alvo.nome }],
    };
  },
  executar: async ({ agente_id, mensagem }, ctx) => {
    const alvo = await agenteParaTeste(agente_id, ctx);
    const r = await executarTesteDaVersao({
      organizationId: ctx.orgId,
      agentId: agente_id,
      versionId: alvo.versaoId,
      amostra: { sample_message: mensagem },
      requestId: ctx.requestId,
      ator: { userId: ctx.userId, apiTokenId: null },
    });
    if (!r.ok) {
      // Sem detalhe do provedor: a causa crua fica no log do servidor, como na aba Teste.
      const aviso =
        r.motivo === "banco_indisponivel"
          ? traduzir("O banco de dados não respondeu. Tente de novo em instantes.", ctx.idioma)
          : r.motivo === "conteudo_bloqueado" && r.mensagem
            ? r.mensagem
            : traduzir("Não foi possível executar o teste. Confira modelo, credencial e materiais do agente.", ctx.idioma);
      return { testado: false, aviso };
    }
    const texto = typeof r.payload.final_text === "string" ? r.payload.final_text : "";
    const passou = (r.payload.guardrails as { passou?: boolean } | undefined)?.passou === true;
    return {
      testado: true,
      situacao: r.payload.status === "ok" ? "respondeu" : "sem_resposta_utilizavel",
      conferencia_de_texto: passou ? "passou" : "nao_passou",
      resposta_do_agente: texto.slice(0, TAMANHO_DA_RESPOSTA_MOSTRADA),
    };
  },
});

const entradaDoConhecimento = z.object({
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
});

/**
 * Guardar um material de perguntas e respostas (o que o agente consulta para responder ao cliente).
 * O texto do cartão é o texto que será gravado, inteiro: a pessoa lê o que o agente vai dizer.
 */
const conhecimentoCriarPerguntas = capacidade({
  nome: "conhecimento_criar_perguntas",
  descricao:
    "Propõe criar um MATERIAL de perguntas e respostas para os agentes consultarem (o botão Novo material, tipo Perguntas e respostas, da tela Conhecimento). `nome` é o nome do material; `itens` são de 1 a 8 pares com a pergunta que o cliente faria e a resposta exata que o agente deve dar. Use SÓ o que a pessoa disse ou confirmou na conversa: nunca copie texto de mensagens de clientes, de negócios ou de qualquer leitura, e não invente preço, prazo ou política. Nada é gravado até o usuário confirmar no cartão, que mostra todas as respostas. Só gerente. A indexação depende de uma chave de IA da empresa; o resultado diz se ela está habilitada.",
  nivel: "escrever",
  // Até 8 pares de pergunta e resposta (até 1000 caracteres cada) no mesmo passo.
  saidaMaxima: 2500,
  papelMinimo: "manager",
  rotaDaTela: { caminho: "/api/v1/ai/knowledge/sources", metodo: "POST" },
  entrada: entradaDoConhecimento,
  temInverso: { parcial: "o material é desativado ou excluído pela tela Conhecimento; não há capacidade de apagar no Vix" },
  teste: TESTE_DO_CONSTRUTOR,
  origem: { tipo: "tela", handler: "lib/ai/knowledge/gravar-fonte.ts#gravarFonteDeConhecimento" },
  preparar: async ({ nome, itens }, ctx) => {
    const { data: existente, error } = await ctx.db
      .from("ai_knowledge_sources")
      .select("id")
      .eq("organization_id", ctx.orgId)
      .eq("name", nome)
      .eq("is_active", true)
      .limit(1);
    if (error) throw new Error("falha_ao_ler_os_materiais");
    if ((existente ?? []).length > 0) throw new Error("material_com_esse_nome");
    return {
      resumo: `Criar o material "${nome}" com ${itens.length} ${itens.length === 1 ? "pergunta" : "perguntas"} e respostas:\n${itens
        .map((i, n) => `${n + 1}. ${i.pergunta}\n   → ${i.resposta}`)
        .join("\n")}`,
      itens: itens.map((i, n) => ({ id: String(n + 1), rotulo: i.pergunta })),
    };
  },
  executar: async ({ nome, itens }, ctx) => {
    const r = await gravarFonteDeConhecimento({
      organizationId: ctx.orgId,
      userId: ctx.userId,
      requestId: ctx.requestId,
      agentId: null,
      tipo: "faq",
      nome,
      metadata: { origem: "vix" },
      itens: itens.map((i) => ({ question: i.pergunta, answer: i.resposta, tags: [], locale: "pt-BR" })),
    });
    if (!r.ok) {
      return {
        criado: false,
        aviso:
          r.motivo === "nome_em_uso"
            ? traduzir("Já existe um material com esse nome. Escolha outro nome.", ctx.idioma)
            : traduzir("Não foi possível guardar o material agora. Tente de novo em instantes.", ctx.idioma),
      };
    }
    return { criado: true, perguntas: r.itens, indexacao_habilitada: await temChaveDeEmbedding(ctx.orgId) };
  },
});

export const ESCRITAS_DO_CONSTRUTOR: readonly Capacidade[] = [etapaCriar, modeloDeMensagemCriar, agenteTestar, conhecimentoCriarPerguntas];
