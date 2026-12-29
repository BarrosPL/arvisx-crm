/**
 * A FICHA DO NEGÓCIO PELO VIX (decisão do dono de 25/12/2026, Fase 1, item 4).
 *
 *  - `ficha_ler`: o que está na ficha agora (a ficha também já vai no prompt;
 *    a leitura serve para o modelo conferir antes de propor mudança);
 *  - `ficha_atualizar`: propõe mudar campos da ficha. O cartão mostra cada
 *    campo de antes e depois; só o clique de um ADMINISTRADOR grava. O inverso
 *    é a mesma capacidade com o texto antigo (o antes fica no cartão e no
 *    resultado), ou a tela IA › Vix.
 *
 *  - `perfil_ler` (PR-B do "Vix implantador", 27/12/2026): a ficha e o que a
 *    Equipe pronta sabe do negócio (instalada? em ensaio ou ativa? o nome, o
 *    que faz, a cidade, quando chamar uma pessoa). `ficha_ler` fica como apelido.
 *
 * Desde o PR-B a ficha ENTRA no texto dos agentes da Equipe pronta (seção "O
 * que o dono definiu"), mas só por VERSÃO NOVA (decisão D2 do dono): gravar a
 * ficha deixa a equipe "desatualizada", e quem leva a mudança aos clientes é
 * `equipe_atualizar` (D3: simples em ensaio, reforçado com a equipe ativa).
 * Por isso `ficha_atualizar` em si não alcança o cliente final. Origem
 * `propria`: só mexe em tabela do assistente (e nos espelhos do questionário,
 * que também só valem por versão nova), por isso é oferecida mesmo com as
 * escritas do CRM desligadas. A gravação é `gravarPerfil` (uma transação, com
 * histórico e origem "vix"), com a organização da SESSÃO, e só no clique.
 */
import { z } from "zod";

import { getRequestPool } from "@/lib/agent-engine/db/request-pool";
import { audit } from "@/lib/audit";
import { traduzir } from "@/lib/i18n/dicionario";

import {
  CAMPOS_DA_FICHA,
  diferencaDaFicha,
  gravarPerfil,
  lerFicha,
  NOMES_DOS_CAMPOS,
  TAMANHO_MAXIMO_DO_CAMPO,
  type CampoDaFicha,
  type MudancaDaFicha,
  type PoolDoPerfil,
} from "../ficha";
import { capacidade, type Capacidade } from "../tipos";

export const TESTE_DA_FICHA = "tests/unit/assistente-ficha.test.ts";

interface DependenciasDaFicha {
  /** O Postgres que grava o perfil (a tabela só aceita escrita do servidor). */
  pool: () => PoolDoPerfil;
}
const dependenciasDeProducao: DependenciasDaFicha = { pool: () => getRequestPool() as unknown as PoolDoPerfil };
let dependencias: DependenciasDaFicha = dependenciasDeProducao;
/** Só os testes trocam as dependências. */
export function trocarDependenciasDaFicha(d: Partial<DependenciasDaFicha> | null): void {
  dependencias = d === null ? dependenciasDeProducao : { ...dependenciasDeProducao, ...d };
}

const campoDaEntrada = z.string().trim().max(TAMANHO_MAXIMO_DO_CAMPO).optional();
const entradaDaFicha = z.object(
  Object.fromEntries(NOMES_DOS_CAMPOS.map((c) => [c, campoDaEntrada])) as Record<CampoDaFicha, typeof campoDaEntrada>,
);

async function lerAFicha(ctx: Parameters<Capacidade["executar"]>[1]) {
  const f = await lerFicha(ctx.db, ctx.orgId);
  return { ficha: Object.fromEntries(NOMES_DOS_CAMPOS.map((c) => [c, f[c]])), atualizada_em: f.atualizada_em };
}

const fichaLer = capacidade({
  nome: "ficha_ler",
  descricao:
    "Apelido antigo de perfil_ler: lê só a FICHA DO NEGÓCIO desta empresa. Prefira perfil_ler.",
  nivel: "ler",
  papelMinimo: "viewer",
  rotaDaTela: null,
  entrada: z.object({}),
  temInverso: "nao_se_aplica",
  teste: TESTE_DA_FICHA,
  origem: { tipo: "propria" },
  executar: async (_e, ctx) => lerAFicha(ctx),
});

const texto = (v: unknown, teto = 300): string => (typeof v === "string" ? v.trim().slice(0, teto) : "");
const objeto = (v: unknown): Record<string, unknown> => (typeof v === "object" && v !== null && !Array.isArray(v) ? (v as Record<string, unknown>) : {});

const perfilLer = capacidade({
  nome: "perfil_ler",
  descricao:
    "Lê o PERFIL DO NEGÓCIO desta empresa: a ficha (o que vende, serviços, para quem, onde atende, horários, preços, como vende, por onde o cliente chega, políticas, quem da equipe atende o quê, tom, o que pode e o que nunca pode prometer, quando chamar uma pessoa, observações) e o que a Equipe pronta já sabe (se está instalada, se está em ensaio ou ativa, nome, o que faz, cidade, quando chamar uma pessoa). Leia antes de perguntar algo do negócio (não pergunte o que já está aqui) e antes de propor mudança na ficha.",
  nivel: "ler",
  papelMinimo: "viewer",
  rotaDaTela: null,
  entrada: z.object({}),
  temInverso: "nao_se_aplica",
  teste: TESTE_DA_FICHA,
  origem: { tipo: "propria" },
  executar: async (_e, ctx) => {
    const ficha = await lerAFicha(ctx);
    const { data, error } = await ctx.db
      .from("equipe_pronta_perfis")
      .select("estado, modo, respostas")
      .eq("organization_id", ctx.orgId)
      .maybeSingle();
    if (error) throw new Error("falha_ao_ler_o_perfil");
    const linha = data as { estado?: unknown; modo?: unknown; respostas?: unknown } | null;
    const respostas = objeto(linha?.respostas);
    const negocio = objeto(respostas.negocio);
    const humano = objeto(respostas.humano);
    const instalada = linha?.estado === "instalado";
    return {
      ...ficha,
      equipe_pronta: {
        instalada,
        modo: instalada ? (linha?.modo === "ativo" ? "ativo" : "ensaio") : null,
        nome: texto(negocio.nome, 120),
        o_que_faz: texto(negocio.o_que_faz, 1000),
        cidade: texto(negocio.cidade, 120),
        quando_chamar_uma_pessoa: Array.isArray(humano.situacoes) ? humano.situacoes.map((s) => texto(s, 200)).filter((s) => s !== "") : [],
      },
    };
  },
});

const fichaAtualizar = capacidade({
  nome: "ficha_atualizar",
  descricao:
    "Propõe GUARDAR na ficha do negócio o que a pessoa contou (o_que_vende, servicos, para_quem, onde_atende, horarios, precos, como_vende, canais_de_entrada, politicas, equipe, tom, pode_prometer, nao_pode_prometer, quando_chamar_humano, observacoes). Mande SÓ os campos que mudam, com o texto completo do campo como deve ficar (texto vazio apaga o campo). Use as palavras da pessoa; nunca invente preço, horário ou política. O cartão mostra cada campo de antes e depois; nada muda até um administrador confirmar. Use quando a pessoa contar um fato do negócio (serviços, horário, onde atende, o que nunca prometer...). A ficha vai para o texto dos agentes da Equipe pronta, mas SÓ depois de equipe_atualizar (se o resultado trouxer equipe_precisa_atualizar, proponha equipe_atualizar em seguida); agentes fora da Equipe pronta NÃO a leem. Para ensinar ao agente a resposta exata a uma pergunta de cliente (\"coloca no agente\"), use conhecimento_criar_perguntas.",
  nivel: "escrever",
  papelMinimo: "admin",
  rotaDaTela: null,
  entrada: entradaDaFicha,
  temInverso: { capacidade: "ficha_atualizar" },
  teste: TESTE_DA_FICHA,
  origem: { tipo: "propria" },
  saidaMaxima: 1500,
  preparar: async (e, ctx) => {
    const t = (s: string) => traduzir(s, ctx.idioma);
    const atual = await lerFicha(ctx.db, ctx.orgId);
    const mudancas = diferencaDaFicha(atual, e as MudancaDaFicha);
    if (mudancas.length === 0) throw new Error("nada_a_alterar");
    const corta = (s: string) => (s.length > 300 ? `${s.slice(0, 300)}…` : s);
    return {
      resumo: [
        t("Guardar na ficha do negócio (o Vix lê a ficha em toda conversa; os agentes da Equipe pronta passam a usar depois de atualizar a equipe):"),
        ...mudancas.map((m) => `- ${t(m.rotulo)}: ${corta(m.antes) || "—"} → ${corta(m.depois) || "—"}`),
      ].join("\n"),
      itens: [{ id: ctx.orgId, rotulo: t("Ficha do negócio") }],
    };
  },
  executar: async (e, ctx) => {
    const antes = await lerFicha(ctx.db, ctx.orgId);
    const mudancas = diferencaDaFicha(antes, e as MudancaDaFicha);
    if (mudancas.length === 0) return { alterada: false, aviso: traduzir("A ficha já estava assim.", ctx.idioma) };
    const so = Object.fromEntries(mudancas.map((m) => [m.campo, m.depois])) as MudancaDaFicha;
    const r = await gravarPerfil(dependencias.pool(), ctx.orgId, ctx.userId, "vix", so);
    if (r.mudancas.length === 0) return { alterada: false, aviso: traduzir("A ficha já estava assim.", ctx.idioma) };
    void audit({
      action: "assistente.ficha_alterada",
      actorUserId: ctx.userId,
      organizationId: ctx.orgId,
      resourceType: "assistente_fichas",
      resourceId: ctx.orgId,
      requestId: ctx.requestId,
      metadata: { via: "assistente", campos: r.mudancas.map((m) => m.campo) },
    });
    return {
      alterada: true,
      campos: r.mudancas.map((m) => CAMPOS_DA_FICHA.find((c) => c.campo === m.campo)?.rotulo ?? m.campo),
      // O DESFAZER: o texto de antes de cada campo, para propor a volta com ficha_atualizar.
      desfazer: { capacidade: "ficha_atualizar", entrada: Object.fromEntries(r.mudancas.map((m) => [m.campo, m.antes])) },
      // A ficha entra no texto da Equipe pronta só por versão nova (D2): o próximo passo é atualizar.
      ...(r.equipeInstalada
        ? {
            equipe_precisa_atualizar: true,
            proximo_passo: "equipe_atualizar",
            modo_da_equipe: r.modoDaEquipe,
            aviso: traduzir(
              r.modoDaEquipe === "ativo"
                ? "A equipe está ATIVA: a ficha nova só chega aos clientes depois de atualizar a equipe (cartão reforçado, digite confirmar)."
                : "A ficha nova só chega aos agentes da equipe depois de atualizar a equipe (em ensaio, cartão simples).",
              ctx.idioma,
            ),
          }
        : {}),
    };
  },
});

export const CAPACIDADES_DA_FICHA: readonly Capacidade[] = [perfilLer, fichaLer, fichaAtualizar];
