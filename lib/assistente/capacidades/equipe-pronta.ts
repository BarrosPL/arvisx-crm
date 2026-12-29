/**
 * O VIX MONTA A EQUIPE PRONTA PELA CONVERSA: `equipe_pronta_instalar`.
 *
 * O dono conta o negócio ao Vix; o Vix junta isso num cartão que mostra, em
 * palavras, o que vai ser criado. Só o clique do usuário executa: grava as
 * respostas do questionário (como a tela faz) e instala a equipe pelo MESMO
 * instalador da tela (`instalarEquipePronta`).
 *
 * O que NÃO faz, de propósito:
 *  - não liga o WhatsApp nem fala com cliente final: a equipe nasce em ENSAIO;
 *  - não sobrescreve agente que o cliente editou à mão (`forcar` não existe aqui:
 *    a recusa volta como aviso e a pessoa decide pela tela);
 *  - não escolhe canal nem funil por conta própria (`onde` fica de fora: com mais
 *    de uma opção, o instalador recusa e pede a escolha pela tela).
 *
 * Papel `admin`, como a rota de instalar. O plano é conferido pelo executor, pela
 * `rotaDaTela` (`/api/v1/ai/equipe-pronta` está em `lib/cobranca/rotas-do-plano.ts`).
 *
 * E `equipe_atualizar` (PR-A do "Vix implantador", 27/12/2026): reinstala a
 * equipe que JÁ existe, sem `forcar`, para os agentes "desatualizados"
 * ganharem a versão nova (o material ligado à equipe, as respostas do
 * questionário). Cartão REFORÇADO sempre: ver `NIVEL_DO_CARTAO_DE_ATUALIZAR_A_EQUIPE`.
 */
import type pg from "pg";
import { z } from "zod";

import { getRequestPool } from "@/lib/agent-engine/db/request-pool";
import { fusoSugeridoPelaCidade } from "@/lib/ai/equipe-pronta/fusos";
import { lerEstadoDaEquipe, type EstadoDaEquipe } from "@/lib/ai/equipe-pronta/estado";
import { EquipeProntaError, instalarEquipePronta, type ResultadoDaInstalacao } from "@/lib/ai/equipe-pronta/instalar";
import { TIPOS_DE_NEGOCIO } from "@/lib/ai/equipe-pronta/nichos/tipos";
import { portasDeProducao } from "@/lib/ai/equipe-pronta/portas";
import { portasDoEstadoDeProducao } from "@/lib/ai/equipe-pronta/portas-do-estado";
import { audit } from "@/lib/audit";
import { traduzir } from "@/lib/i18n/dicionario";
import { perfilSchema, PRIMEIROS_PASSOS, TONS_DO_ATENDENTE, type PerfilDoNegocio } from "@/lib/schemas/equipe-pronta";
import { createAdminClient } from "@/lib/supabase/admin";

import { capacidade, type Capacidade, type ContextoDoAssistente, type Nivel, type RascunhoDoCartao } from "../tipos";

export const TESTE_DA_EQUIPE_PRONTA = "tests/unit/assistente-equipe-pronta-instalar.test.ts";

const linha = (max: number) => z.string().trim().min(1).max(max);

const entradaDaEquipe = z
  .object({
    negocio: z.object({
      nome: linha(120),
      o_que_faz: linha(1000),
      cidade: z.string().trim().max(120).optional(),
      /** O ramo, quando um dos pacotes prontos serve (ex.: clínica, imobiliária); sem certeza, fica de fora. */
      tipo_de_negocio: z.enum(TIPOS_DE_NEGOCIO).optional(),
    }),
    atendente: z.object({
      nome: linha(60),
      tom: z.enum(TONS_DO_ATENDENTE).optional(),
      /** Cliente, paciente, aluno… a palavra é da empresa. */
      como_chamar: linha(40).optional(),
    }),
    primeiro_passo: z.object({
      tipo: z.enum(PRIMEIROS_PASSOS),
      /** Só para `agendar`: o nome do tipo de atendimento que vai para a agenda (ex.: "Avaliação odontológica"). */
      agenda_nome: linha(80).optional(),
      agenda_duracao_minutos: z.number().int().min(5).max(480).optional(),
    }),
    perguntas_de_qualificacao: z.array(linha(200)).max(5).optional(),
    formas_de_pagamento: z.string().trim().max(1000).optional(),
    perguntas_frequentes: z.string().trim().max(20000).optional(),
    chamar_uma_pessoa_quando: z.array(linha(200)).max(10).optional(),
    /** Só o que o dono respondeu à pergunta "a atendente pode informar preço pelo WhatsApp?". Sem resposta, fica de fora (padrão: não informa). */
    informa_preco_por_mensagem: z.boolean().optional(),
  })
  .refine((e) => e.primeiro_passo.tipo !== "agendar" || Boolean(e.primeiro_passo.agenda_nome), {
    path: ["primeiro_passo", "agenda_nome"],
    message: "agenda_nome é obrigatório quando o primeiro passo é agendar",
  });

type EntradaDaEquipe = z.infer<typeof entradaDaEquipe>;

type Respostas = Record<string, Record<string, unknown> | undefined>;

/** Os blocos que a conversa preenche, por cima do que a empresa já tinha salvo. Só o que a pessoa disse muda. */
export function respostasDaConversa(existentes: unknown, e: EntradaDaEquipe): Respostas {
  const antes = (existentes !== null && typeof existentes === "object" ? existentes : {}) as Respostas;
  const sobre = (bloco: string, novo: Record<string, unknown>): Record<string, unknown> => ({
    ...(antes[bloco] ?? {}),
    ...Object.fromEntries(Object.entries(novo).filter(([, v]) => v !== undefined)),
  });

  const cidade = e.negocio.cidade;
  const fuso = cidade ? fusoSugeridoPelaCidade(cidade) : null;

  const primeiroPasso: Record<string, unknown> = { tipo: e.primeiro_passo.tipo };
  if (e.primeiro_passo.tipo === "agendar" && e.primeiro_passo.agenda_nome) {
    const jaTinha = antes.primeiro_passo?.agenda as { modo?: string } | undefined;
    // Uma agenda que a empresa já escolheu (tipo existente) não é trocada por uma nova da conversa.
    primeiroPasso.agenda =
      jaTinha?.modo === "existente"
        ? jaTinha
        : {
            modo: "criar",
            nome: e.primeiro_passo.agenda_nome,
            duracao_minutos: e.primeiro_passo.agenda_duracao_minutos ?? 30,
            pago: false,
          };
  }

  const respostas: Respostas = {
    ...antes,
    negocio: sobre("negocio", { nome: e.negocio.nome, o_que_faz: e.negocio.o_que_faz, cidade, tipo_de_negocio: e.negocio.tipo_de_negocio, ...(fuso ? { fuso } : {}) }),
    atendente: sobre("atendente", { nome: e.atendente.nome, tom: e.atendente.tom, como_chamar: e.atendente.como_chamar }),
    primeiro_passo: sobre("primeiro_passo", primeiroPasso),
  };
  if (e.perguntas_de_qualificacao) respostas.qualificacao = sobre("qualificacao", { perguntas: e.perguntas_de_qualificacao });
  if (e.formas_de_pagamento !== undefined) respostas.regras = sobre("regras", { formas_de_pagamento: e.formas_de_pagamento });
  if (e.perguntas_frequentes !== undefined) respostas.faq = sobre("faq", { texto: e.perguntas_frequentes });
  if (e.informa_preco_por_mensagem !== undefined) respostas.oferta = sobre("oferta", { informa_preco_por_mensagem: e.informa_preco_por_mensagem });
  if (e.chamar_uma_pessoa_quando) respostas.humano = sobre("humano", { situacoes: e.chamar_uma_pessoa_quando });
  // `onde` (canal, funil, telefones de teste) nunca vem da conversa.
  return respostas;
}

/** O que a conversa mais o que já estava salvo formam um perfil válido? */
export function perfilDaConversa(existentes: unknown, e: EntradaDaEquipe): { ok: true; perfil: PerfilDoNegocio; respostas: Respostas } | { ok: false } {
  const respostas = respostasDaConversa(existentes, e);
  const lido = perfilSchema.safeParse(respostas);
  return lido.success ? { ok: true, perfil: lido.data, respostas } : { ok: false };
}

/** Os quatro agentes, como o dono os conhece. */
const AGENTES_DA_EQUIPE = ["Atendimento", "Agendamento", "Propostas", "Recuperação"] as const;

export function resumoDoCartao(p: PerfilDoNegocio, t: (s: string) => string): string {
  const linhas: string[] = [
    `${t("Montar a equipe de atendimento de")} ${p.negocio.nome} (${p.negocio.o_que_faz}).`,
    `${t("Atendente")}: ${p.atendente.nome}, ${t("tom")} ${p.atendente.tom}, ${t("chamando quem escreve de")} ${p.atendente.como_chamar}.`,
  ];
  const agenda = p.primeiro_passo.agenda;
  if (p.primeiro_passo.tipo === "agendar") {
    linhas.push(
      agenda?.modo === "criar"
        ? `${t("Primeiro passo: agendar")} — ${agenda.nome} (${agenda.duracao_minutos} min). ${t("A agenda nasce com o responsável disponível de segunda a sexta, das 8h às 18h; dá para ajustar depois.")}`
        : t("Primeiro passo: agendar, usando o tipo de agenda que a empresa já escolheu."),
    );
  } else if (p.primeiro_passo.tipo === "proposta") {
    linhas.push(t("Primeiro passo: enviar uma proposta."));
  } else {
    linhas.push(t("Primeiro passo: passar para uma pessoa da equipe."));
  }
  if (p.negocio.cidade) linhas.push(`${t("Cidade")}: ${p.negocio.cidade} (${t("fuso")} ${p.negocio.fuso}).`);
  if (p.qualificacao.perguntas.length > 0) {
    linhas.push(`${t("Perguntas que a equipe faz para conhecer o cliente")}:\n${p.qualificacao.perguntas.map((q, n) => `${n + 1}. ${q}`).join("\n")}`);
  }
  if (p.regras.formas_de_pagamento) linhas.push(`${t("Formas de pagamento")}: ${p.regras.formas_de_pagamento}`);
  linhas.push(
    p.oferta.informa_preco_por_mensagem
      ? t("Preço: a atendente pode informar pelo WhatsApp, só o valor cadastrado em Produtos.")
      : t("Preço: a atendente não informa valor pelo WhatsApp; o valor vem na proposta ou com a equipe."),
  );
  if (p.humano.situacoes.length > 0) linhas.push(`${t("Chama uma pessoa da equipe quando")}: ${p.humano.situacoes.join(", ")}.`);
  if (p.faq.texto) {
    const faq = p.faq.texto.length > 600 ? `${p.faq.texto.slice(0, 600).trimEnd()}…` : p.faq.texto;
    linhas.push(`${t("Perguntas frequentes e políticas")}:\n${faq}`);
  }
  linhas.push(
    `${t("Vai criar 4 agentes")} (${AGENTES_DA_EQUIPE.join(", ")}), ${t("o funil e a agenda.")} ${t("Tudo começa em ENSAIO: ninguém escreve para os seus clientes até você ativar a equipe e conectar o WhatsApp.")}`,
  );
  return linhas.join("\n");
}

interface Dependencias {
  pool: () => pg.Pool;
  instalar: (ctx: ContextoDoAssistente) => Promise<ResultadoDaInstalacao>;
  /** O estado que a tela Equipe pronta mostra (agentes em dia, desatualizados ou editados à mão). */
  estado: (ctx: ContextoDoAssistente) => Promise<EstadoDaEquipe>;
}

const dependenciasDeProducao: Dependencias = {
  pool: () => getRequestPool(),
  instalar: (ctx) =>
    instalarEquipePronta(getRequestPool(), portasDeProducao(createAdminClient()), { orgId: ctx.orgId, userId: ctx.userId }),
  estado: (ctx) => lerEstadoDaEquipe(getRequestPool(), portasDoEstadoDeProducao(createAdminClient()), ctx.orgId),
};

let dependencias: Dependencias = dependenciasDeProducao;
/** Só os testes trocam as dependências. */
export function trocarDependenciasDaEquipePronta(d: Partial<Dependencias> | null): void {
  dependencias = d === null ? dependenciasDeProducao : { ...dependenciasDeProducao, ...d };
}

async function respostasSalvas(ctx: ContextoDoAssistente): Promise<unknown> {
  const { rows } = await dependencias.pool().query("select respostas from equipe_pronta_perfis where organization_id = $1", [ctx.orgId]);
  return rows[0]?.respostas ?? {};
}

const equipeProntaInstalar = capacidade({
  nome: "equipe_pronta_instalar",
  descricao:
    "Propõe MONTAR a Equipe pronta (4 agentes de IA: Atendimento, Agendamento, Propostas e Recuperação, mais funil e agenda) com o que o dono JÁ contou na conversa: o botão 'Montar minha equipe em minutos' da tela Agentes, sem ele precisar preencher o questionário. Use quando o dono quiser a equipe de atendimento pronta e você já souber o nome e o que a empresa faz, o nome da atendente, e o primeiro passo (agendar, enviar proposta ou passar para uma pessoa). NÃO pergunte de novo o que ele já disse; pergunte só o que faltar. `perguntas_frequentes` e `formas_de_pagamento` são o que o dono escreveu, em texto corrido (nunca invente política, preço ou horário). PREÇO: o valor mora no catálogo (tela Produtos), nunca no FAQ; não ponha preço em `perguntas_frequentes`. Se o dono citou valores, PERGUNTE se a atendente pode informar preço pelo WhatsApp e passe a resposta em `informa_preco_por_mensagem`. Se ele não falou de preço, NÃO segure o cartão por isso: com nome, o que faz, atendente e primeiro passo, chame esta ferramenta nesta resposta sem `informa_preco_por_mensagem` (ela não informa preço) e pergunte depois do cartão. Duração da agenda também é opcional. Se for sim, diga que os valores precisam estar em Produtos e ofereça cadastrá-los (`produto_criar`, cartão reforçado) ou que ele cadastre na tela; a atendente só cita o que estiver lá. Nada é criado até o dono confirmar no cartão. A equipe nasce em ENSAIO: não fala com cliente e não liga o WhatsApp; depois de instalar, ofereça testar cada agente (`agente_testar`) e explique que ativar exige conectar o WhatsApp pela tela Conexões.",
  nivel: "escrever",
  // O questionário inteiro vai num passo só (perguntas frequentes e pagamento em texto corrido).
  saidaMaxima: 3000,
  papelMinimo: "admin",
  rotaDaTela: { caminho: "/api/v1/ai/equipe-pronta/instalar", metodo: "POST" },
  entrada: entradaDaEquipe,
  temInverso: {
    parcial: "a equipe pode ser pausada ou ajustada pela tela Equipe pronta; não há capacidade de apagar agentes no Vix",
  },
  teste: TESTE_DA_EQUIPE_PRONTA,
  origem: { tipo: "tela", handler: "lib/ai/equipe-pronta/instalar.ts#instalarEquipePronta" },
  preparar: async (entrada, ctx): Promise<RascunhoDoCartao> => {
    const feito = perfilDaConversa(await respostasSalvas(ctx), entrada);
    if (!feito.ok) throw new Error("perfil_incompleto");
    const t = (s: string) => traduzir(s, ctx.idioma);
    return {
      resumo: resumoDoCartao(feito.perfil, t),
      itens: [{ id: "equipe", rotulo: `${t("Equipe de atendimento de")} ${feito.perfil.negocio.nome}` }],
    };
  },
  executar: async (entrada, ctx) => {
    const salvas = await respostasSalvas(ctx);
    const feito = perfilDaConversa(salvas, entrada);
    if (!feito.ok) return { instalado: false, aviso: traduzir("Faltam dados para montar a equipe. Tente de novo pelo Vix.", ctx.idioma) };

    // As respostas vão para o mesmo lugar em que a tela as grava (bloco a bloco, só os que a conversa trouxe).
    const blocos = Object.keys(feito.respostas).filter((b) => JSON.stringify(feito.respostas[b]) !== JSON.stringify((salvas as Respostas)[b]));
    await dependencias.pool().query(
      `insert into equipe_pronta_perfis (organization_id, respostas, updated_by)
       values ($1, $2::jsonb, $3)
       on conflict (organization_id) do update
         set respostas = equipe_pronta_perfis.respostas || excluded.respostas,
             updated_by = excluded.updated_by`,
      [ctx.orgId, JSON.stringify(feito.respostas), ctx.userId],
    );
    void audit({
      action: "ai.equipe_pronta_perfil_salvo",
      actorUserId: ctx.userId,
      organizationId: ctx.orgId,
      resourceType: "equipe_pronta_perfis",
      resourceId: ctx.orgId,
      requestId: ctx.requestId,
      // Quais blocos mudaram, nunca o conteúdo (a trilha é append-only).
      metadata: { blocos: blocos.sort(), origem: "vix" },
    });

    try {
      const r = await dependencias.instalar(ctx);
      void audit({
        action: "ai.equipe_pronta_instalada",
        actorUserId: ctx.userId,
        organizationId: ctx.orgId,
        resourceType: "equipe_pronta_perfis",
        resourceId: ctx.orgId,
        requestId: ctx.requestId,
        metadata: {
          forcar: false,
          origem: "vix",
          criados: r.criados,
          agentes: r.agentes.map((a) => ({ papel: a.papel, agent_id: a.agent_id, acao: a.acao, publicado: a.publicado })),
          router_id: r.instalacao.router_id,
          channel_session_id: r.instalacao.channel_session_id,
        },
      });
      return {
        instalado: true,
        modo: "ensaio",
        agentes: r.agentes.map((a) => ({ papel: a.papel, agent_id: a.agent_id, acao: a.acao })),
        criados: r.criados,
        ...(feito.perfil.oferta.informa_preco_por_mensagem
          ? { aviso_de_preco: traduzir("Cadastre os valores em Produtos: a atendente só informa preço que estiver no catálogo.", ctx.idioma) }
          : {}),
      };
    } catch (erro) {
      // Recusa de negócio (agente editado à mão, mais de um canal ou funil…): vai como aviso, com o
      // que o instalador disse. As respostas ficam salvas, então a tela retoma de onde parou.
      if (erro instanceof EquipeProntaError) {
        return { instalado: false, respostas_salvas: true, motivo: erro.codigo, aviso: erro.message };
      }
      throw erro;
    }
  },
});

// ───────────────────────── atualizar a equipe ─────────────────────────

/**
 * D3, DECIDIDA pelo dono (especificação "Vix implantador", 27/12/2026):
 * atualizar a equipe em ENSAIO (só os telefones de teste falam com ela) é
 * cartão SIMPLES; com a equipe ATIVA (clientes reais), cartão REFORÇADO (a
 * pessoa digita a palavra confirmar). A capacidade declara o nível MAIS forte;
 * o cartão nasce simples pelo `nivel: "escrever"` do rascunho, só em ensaio.
 * Ao confirmar, `preparar` roda de novo: se a equipe foi ativada no meio, o
 * cartão simples é recusado e a pessoa pede o cartão de novo.
 */
export const NIVEL_DO_CARTAO_DE_ATUALIZAR_A_EQUIPE: Nivel = "sensivel";

const AGENTE_POR_PAPEL: Record<string, string> = {
  sdr: "Atendimento",
  agendamento: "Agendamento",
  proposta: "Propostas",
  recuperacao: "Recuperação",
};

const equipeAtualizar = capacidade({
  nome: "equipe_atualizar",
  descricao:
    "Propõe ATUALIZAR a Equipe pronta já instalada: gera a versão nova dos agentes que ficaram desatualizados (por exemplo, depois de um material criado com destino \"equipe\", ou de mudar as respostas da equipe) e a publica, pelo mesmo instalador da tela Equipe pronta. É assim que o material ligado à equipe chega aos agentes. Agente editado à mão não é sobrescrito: o cartão não nasce e a pessoa decide pela tela. ATENÇÃO: com a equipe ATIVA, clientes reais passam a receber as respostas da versão nova; diga isso antes. Também é assim que a FICHA DO NEGÓCIO nova chega aos agentes da equipe (depois de ficha_atualizar). Em ensaio, cartão simples; com a equipe ATIVA, cartão reforçado (a pessoa digita confirmar). Desfazer: voltar a versão de cada agente (agente_voltar_versao). Só administrador.",
  nivel: NIVEL_DO_CARTAO_DE_ATUALIZAR_A_EQUIPE,
  papelMinimo: "admin",
  rotaDaTela: { caminho: "/api/v1/ai/equipe-pronta/instalar", metodo: "POST" },
  entrada: z.object({}),
  temInverso: { capacidade: "agente_voltar_versao" },
  teste: TESTE_DA_EQUIPE_PRONTA,
  origem: { tipo: "tela", handler: "lib/ai/equipe-pronta/instalar.ts#instalarEquipePronta" },
  preparar: async (_e, ctx): Promise<RascunhoDoCartao> => {
    const t = (s: string) => traduzir(s, ctx.idioma);
    const estado = await dependencias.estado(ctx);
    if (estado.estado !== "instalado") throw new Error("equipe_nao_instalada");
    if (!estado.perfil_completo) throw new Error("perfil_incompleto");
    const editados = estado.agentes.filter((a) => a.situacao === "editado_a_mao");
    if (editados.length > 0) {
      throw new Error(`agente_editado_a_mao: ${editados.map((a) => AGENTE_POR_PAPEL[a.papel] ?? a.nome).join(", ")} (decida pela tela Equipe pronta)`);
    }
    const desatualizados = estado.agentes.filter((a) => a.situacao === "desatualizado" || a.situacao === "nao_instalado");
    if (desatualizados.length === 0) throw new Error("equipe_em_dia");
    const nomes = desatualizados.map((a) => AGENTE_POR_PAPEL[a.papel] ?? a.nome).join(", ");
    const ativa = estado.modo === "ativo";
    return {
      resumo: [
        `${t("Atualizar a Equipe pronta")}: ${t("versão nova de")} ${nomes}.`,
        t("A versão nova leva o que mudou desde a última instalação (por exemplo, a ficha do negócio ou o material ligado à equipe)."),
        ativa
          ? t("ATENÇÃO: a equipe está ATIVA. A partir daqui, clientes reais recebem as respostas da versão nova.")
          : t("A equipe está em ensaio: só os telefones de teste falam com ela."),
        t("Para desfazer, volte a versão de cada agente (peça ao Vix ou use a tela do agente)."),
        ...(ativa ? [t("Para confirmar, digite a palavra confirmar.")] : []),
      ].join("\n"),
      itens: desatualizados.map((a) => ({ id: a.agent_id ?? a.papel, rotulo: AGENTE_POR_PAPEL[a.papel] ?? a.nome })),
      // D3: em ensaio, nada chega a cliente real; o cartão é simples.
      ...(ativa ? {} : { nivel: "escrever" as const }),
    };
  },
  executar: async (_e, ctx) => {
    try {
      const r = await dependencias.instalar(ctx);
      void audit({
        action: "ai.equipe_pronta_instalada",
        actorUserId: ctx.userId,
        organizationId: ctx.orgId,
        resourceType: "equipe_pronta_perfis",
        resourceId: ctx.orgId,
        requestId: ctx.requestId,
        metadata: {
          forcar: false,
          origem: "vix",
          motivo: "atualizar",
          criados: r.criados,
          agentes: r.agentes.map((a) => ({ papel: a.papel, agent_id: a.agent_id, acao: a.acao, publicado: a.publicado })),
        },
      });
      return {
        atualizada: true,
        agentes: r.agentes.map((a) => ({ papel: a.papel, agent_id: a.agent_id, acao: a.acao, publicado: a.publicado })),
      };
    } catch (erro) {
      if (erro instanceof EquipeProntaError) {
        return { atualizada: false, motivo: erro.codigo, aviso: erro.message };
      }
      throw erro;
    }
  },
});

export const ESCRITAS_DA_EQUIPE_PRONTA: readonly Capacidade[] = [equipeProntaInstalar, equipeAtualizar];
