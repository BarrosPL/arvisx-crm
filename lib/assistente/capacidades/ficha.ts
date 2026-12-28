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
 * Nenhuma das duas alcança o cliente final: a ficha é texto do próprio
 * assistente. Origem `propria`: só mexe em tabela do assistente, por isso é
 * oferecida mesmo com as escritas do CRM desligadas (como abrir chamado). A
 * gravação é com a chave de serviço (a tabela não tem policy de escrita), com
 * a organização da SESSÃO no filtro, e só no clique.
 */
import type { SupabaseClient } from "@supabase/supabase-js";
import { z } from "zod";

import { audit } from "@/lib/audit";
import { traduzir } from "@/lib/i18n/dicionario";
import { createAdminClient } from "@/lib/supabase/admin";

import {
  CAMPOS_DA_FICHA,
  diferencaDaFicha,
  gravarFicha,
  lerFicha,
  NOMES_DOS_CAMPOS,
  TAMANHO_MAXIMO_DO_CAMPO,
  type CampoDaFicha,
  type MudancaDaFicha,
} from "../ficha";
import { capacidade, type Capacidade } from "../tipos";

export const TESTE_DA_FICHA = "tests/unit/assistente-ficha.test.ts";

interface DependenciasDaFicha {
  /** O cliente que grava a ficha (a tabela só aceita escrita do servidor). */
  clienteDaFicha: () => SupabaseClient;
}
const dependenciasDeProducao: DependenciasDaFicha = { clienteDaFicha: () => createAdminClient() };
let dependencias: DependenciasDaFicha = dependenciasDeProducao;
/** Só os testes trocam as dependências. */
export function trocarDependenciasDaFicha(d: Partial<DependenciasDaFicha> | null): void {
  dependencias = d === null ? dependenciasDeProducao : { ...dependenciasDeProducao, ...d };
}

const campoDaEntrada = z.string().trim().max(TAMANHO_MAXIMO_DO_CAMPO).optional();
const entradaDaFicha = z.object(
  Object.fromEntries(NOMES_DOS_CAMPOS.map((c) => [c, campoDaEntrada])) as Record<CampoDaFicha, typeof campoDaEntrada>,
);

const fichaLer = capacidade({
  nome: "ficha_ler",
  descricao:
    "Lê a FICHA DO NEGÓCIO desta empresa: o que vende, para quem, preços, horários, tom de voz, o que pode e o que nunca pode prometer, quando chamar uma pessoa e observações. A ficha dura entre conversas. Leia antes de propor mudança nela.",
  nivel: "ler",
  papelMinimo: "viewer",
  rotaDaTela: null,
  entrada: z.object({}),
  temInverso: "nao_se_aplica",
  teste: TESTE_DA_FICHA,
  origem: { tipo: "propria" },
  executar: async (_e, ctx) => {
    const f = await lerFicha(ctx.db, ctx.orgId);
    return { ficha: Object.fromEntries(NOMES_DOS_CAMPOS.map((c) => [c, f[c]])), atualizada_em: f.atualizada_em };
  },
});

const fichaAtualizar = capacidade({
  nome: "ficha_atualizar",
  descricao:
    "Propõe GUARDAR na ficha do negócio o que a pessoa contou (o que vende, para_quem, precos, horarios, tom, pode_prometer, nao_pode_prometer, quando_chamar_humano, observacoes). Mande SÓ os campos que mudam, com o texto completo do campo como deve ficar (texto vazio apaga o campo). Use as palavras da pessoa; nunca invente preço, horário ou política. O cartão mostra cada campo de antes e depois; nada muda até um administrador confirmar. Use quando a pessoa contar algo do negócio que vale lembrar nas próximas conversas. A ficha é a memória do Vix: os agentes que atendem clientes NÃO a leem. Para ensinar o agente (\"coloca no agente\"), use conhecimento_criar_perguntas.",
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
        t("Guardar na ficha do negócio (o Vix lê a ficha em toda conversa):"),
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
    await gravarFicha(dependencias.clienteDaFicha(), ctx.orgId, ctx.userId, so);
    void audit({
      action: "assistente.ficha_alterada",
      actorUserId: ctx.userId,
      organizationId: ctx.orgId,
      resourceType: "assistente_fichas",
      resourceId: ctx.orgId,
      requestId: ctx.requestId,
      metadata: { via: "assistente", campos: mudancas.map((m) => m.campo) },
    });
    return {
      alterada: true,
      campos: mudancas.map((m) => CAMPOS_DA_FICHA.find((c) => c.campo === m.campo)?.rotulo ?? m.campo),
      // O DESFAZER: o texto de antes de cada campo, para propor a volta com ficha_atualizar.
      desfazer: { capacidade: "ficha_atualizar", entrada: Object.fromEntries(mudancas.map((m) => [m.campo, m.antes])) },
    };
  },
});

export const CAPACIDADES_DA_FICHA: readonly Capacidade[] = [fichaLer, fichaAtualizar];
