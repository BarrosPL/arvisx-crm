/**
 * O USO DO ASSISTENTE POR ORGANIZAÇÃO, PARA A ADMINISTRAÇÃO DA PLATAFORMA.
 *
 * Não há limite de mensagens por plano. O que a plataforma tem é VISIBILIDADE:
 * quantas mensagens cada organização mandou no mês, e um destaque quando uma
 * delas destoa. O destaque não bloqueia nada; é um aviso para alguém olhar.
 *
 * O critério, com os dois números na configuração da instalação:
 *
 *  1. ABSOLUTO: a organização passou de `VIX_ALERTA_DE_USO_MENSAGENS` mensagens
 *     no mês (padrão 1000).
 *  2. RELATIVO: a organização usou `VIX_ALERTA_DE_USO_MULTIPLO` vezes a mediana
 *     das organizações com uso no mês (padrão 5 vezes). Só vale com pelo menos
 *     três organizações com uso (com menos, mediana não diz nada) e a partir de
 *     `PISO_DO_ALERTA_RELATIVO` mensagens (cinco vezes quase nada ainda é quase
 *     nada).
 *
 * Só contagem e tokens entram aqui: `assistente_usos` não guarda texto.
 */
import type { SupabaseClient } from "@supabase/supabase-js";

import { valorDaInstalacao } from "@/lib/instalacao/config";

export const ALERTA_DE_USO_MENSAGENS_PADRAO = 1000;
export const ALERTA_DE_USO_MULTIPLO_PADRAO = 5;
export const PISO_DO_ALERTA_RELATIVO = 50;
const MINIMO_DE_ORGANIZACOES_PARA_A_MEDIANA = 3;

export interface CriterioDeAlerta {
  mensagens: number;
  multiplo: number;
}

export interface UsoDaOrganizacao {
  organization_id: string;
  mensagens: number;
  tokens_de_entrada: number;
  tokens_de_saida: number;
  falhas: number;
  usuarios: number;
}

export type MotivoDoDestaque = "acima_do_numero" | "acima_da_mediana";

export interface UsoComDestaque extends UsoDaOrganizacao {
  destoa: boolean;
  motivo: MotivoDoDestaque | null;
}

function inteiroEntre(bruto: string | null | undefined, minimo: number, maximo: number, padrao: number): number {
  const texto = (bruto ?? "").trim();
  if (!/^\d{1,7}$/.test(texto)) return padrao;
  const n = Number(texto);
  return n >= minimo && n <= maximo ? n : padrao;
}

/** O critério em vigor. Chave vazia, inválida ou fora da faixa cai no padrão. */
export async function criterioDeAlerta(): Promise<CriterioDeAlerta> {
  const [mensagens, multiplo] = await Promise.all([
    valorDaInstalacao("VIX_ALERTA_DE_USO_MENSAGENS"),
    valorDaInstalacao("VIX_ALERTA_DE_USO_MULTIPLO"),
  ]);
  return {
    mensagens: inteiroEntre(mensagens.valor, 1, 1_000_000, ALERTA_DE_USO_MENSAGENS_PADRAO),
    multiplo: inteiroEntre(multiplo.valor, 2, 1000, ALERTA_DE_USO_MULTIPLO_PADRAO),
  };
}

export function mediana(valores: readonly number[]): number {
  if (valores.length === 0) return 0;
  const ordenados = [...valores].sort((a, b) => a - b);
  const meio = Math.floor(ordenados.length / 2);
  return ordenados.length % 2 === 1 ? ordenados[meio]! : (ordenados[meio - 1]! + ordenados[meio]!) / 2;
}

/** Marca quem destoa e ordena do maior uso para o menor. Pura. */
export function marcarQuemDestoa(usos: readonly UsoDaOrganizacao[], criterio: CriterioDeAlerta): UsoComDestaque[] {
  const comUso = usos.filter((u) => u.mensagens > 0);
  const med = comUso.length >= MINIMO_DE_ORGANIZACOES_PARA_A_MEDIANA ? mediana(comUso.map((u) => u.mensagens)) : null;
  return [...usos]
    .map((u): UsoComDestaque => {
      let motivo: MotivoDoDestaque | null = null;
      if (u.mensagens >= criterio.mensagens) motivo = "acima_do_numero";
      else if (med !== null && med > 0 && u.mensagens >= PISO_DO_ALERTA_RELATIVO && u.mensagens >= med * criterio.multiplo) {
        motivo = "acima_da_mediana";
      }
      return { ...u, destoa: motivo !== null, motivo };
    })
    .sort((a, b) => b.mensagens - a.mensagens);
}

/** O uso do mês corrente, por organização, lido pelo servidor. `null` = leitura falhou. */
export async function usoDoMes(admin: SupabaseClient): Promise<UsoDaOrganizacao[] | null> {
  const { data, error } = await admin.rpc("fn_assistente_uso_do_mes");
  if (error) return null;
  return ((data ?? []) as Record<string, unknown>[]).map((l) => ({
    organization_id: String(l.organization_id),
    mensagens: Number(l.mensagens ?? 0),
    tokens_de_entrada: Number(l.tokens_de_entrada ?? 0),
    tokens_de_saida: Number(l.tokens_de_saida ?? 0),
    falhas: Number(l.falhas ?? 0),
    usuarios: Number(l.usuarios ?? 0),
  }));
}

// ═══ O PAINEL DE USO DO VIX (Fase 1, decisão do dono de 25/12/2026) ═══
//
// Quanto o Vix custa, o que ele faz e se as pessoas aceitam o que ele propõe,
// num período. Três leituras do servidor (migration 9860) e uma soma pura. Só
// números e nomes de ferramenta: nenhum texto de conversa entra aqui.

export const PERIODOS_DO_PAINEL = [1, 7, 30, 90] as const;
export type PeriodoDoPainel = (typeof PERIODOS_DO_PAINEL)[number];

export interface UsoDetalhadoDaOrganizacao {
  organization_id: string;
  mensagens: number;
  pessoas: number;
  conversas: number;
  falhas: number;
  tokens_de_entrada: number;
  tokens_de_saida: number;
  tokens_cache_leitura: number;
  tokens_cache_escrita: number;
  custo_usd_cents: number;
  /** Mensagens sem custo conhecido (as de antes da medição, ou de modelo sem preço). */
  sem_custo: number;
  chamadas_de_ferramenta: number;
  cartoes_propostos: number;
  modelos: string[];
}

export interface UsoDeFerramenta {
  ferramenta: string;
  chamadas: number;
  organizacoes: number;
}

export interface UsoDeCartao {
  capacidade: string;
  propostos: number;
  executados: number;
  recusados: number;
  falharam: number;
  expirados: number;
}

export interface ResumoDoPainel {
  mensagens: number;
  empresas: number;
  pessoas: number;
  custo_usd_cents: number;
  /** Custo médio por mensagem com custo conhecido, em centavos. */
  custo_medio_por_mensagem_usd_cents: number;
  /** Fração da entrada que veio do cache (0 a 1). */
  fracao_do_cache: number;
  falhas: number;
  cartoes_propostos: number;
  cartoes_executados: number;
  /** Executados sobre os que tiveram desfecho (executados + recusados + falharam + expirados). */
  taxa_de_aceite: number | null;
}

const numero = (v: unknown) => {
  const n = Number(v ?? 0);
  return Number.isFinite(n) ? n : 0;
};

/** O começo do período: hoje (UTC) menos `dias - 1` dias, à meia-noite UTC. */
export function inicioDoPeriodo(dias: PeriodoDoPainel, agora: Date = new Date()): string {
  const d = new Date(Date.UTC(agora.getUTCFullYear(), agora.getUTCMonth(), agora.getUTCDate()));
  d.setUTCDate(d.getUTCDate() - (dias - 1));
  return d.toISOString();
}

/** Soma o resumo do painel. Pura. */
export function resumirPainel(orgs: readonly UsoDetalhadoDaOrganizacao[], cartoes: readonly UsoDeCartao[]): ResumoDoPainel {
  const soma = (f: (o: UsoDetalhadoDaOrganizacao) => number) => orgs.reduce((a, o) => a + f(o), 0);
  const mensagens = soma((o) => o.mensagens);
  const comCusto = mensagens - soma((o) => o.sem_custo);
  const custo = soma((o) => o.custo_usd_cents);
  const entrada = soma((o) => o.tokens_de_entrada);
  const executados = cartoes.reduce((a, c) => a + c.executados, 0);
  const comDesfecho = cartoes.reduce((a, c) => a + c.executados + c.recusados + c.falharam + c.expirados, 0);
  return {
    mensagens,
    empresas: orgs.filter((o) => o.mensagens > 0).length,
    pessoas: soma((o) => o.pessoas),
    custo_usd_cents: custo,
    custo_medio_por_mensagem_usd_cents: comCusto > 0 ? custo / comCusto : 0,
    fracao_do_cache: entrada > 0 ? soma((o) => o.tokens_cache_leitura) / entrada : 0,
    falhas: soma((o) => o.falhas),
    cartoes_propostos: cartoes.reduce((a, c) => a + c.propostos, 0),
    cartoes_executados: executados,
    taxa_de_aceite: comDesfecho > 0 ? executados / comDesfecho : null,
  };
}

export interface PainelDeUso {
  organizacoes: UsoDetalhadoDaOrganizacao[];
  ferramentas: UsoDeFerramenta[];
  cartoes: UsoDeCartao[];
}

/** As três leituras do painel, desde `desde`. `null` = alguma falhou. */
export async function painelDeUso(admin: SupabaseClient, desde: string): Promise<PainelDeUso | null> {
  const [o, f, c] = await Promise.all([
    admin.rpc("fn_assistente_painel_de_uso", { p_desde: desde }),
    admin.rpc("fn_assistente_ferramentas_de_uso", { p_desde: desde }),
    admin.rpc("fn_assistente_cartoes_de_uso", { p_desde: desde }),
  ]);
  if (o.error || f.error || c.error) return null;
  const organizacoes = ((o.data ?? []) as Record<string, unknown>[])
    .map((l) => ({
      organization_id: String(l.organization_id),
      mensagens: numero(l.mensagens),
      pessoas: numero(l.pessoas),
      conversas: numero(l.conversas),
      falhas: numero(l.falhas),
      tokens_de_entrada: numero(l.tokens_de_entrada),
      tokens_de_saida: numero(l.tokens_de_saida),
      tokens_cache_leitura: numero(l.tokens_cache_leitura),
      tokens_cache_escrita: numero(l.tokens_cache_escrita),
      custo_usd_cents: numero(l.custo_usd_cents),
      sem_custo: numero(l.sem_custo),
      chamadas_de_ferramenta: numero(l.chamadas_de_ferramenta),
      cartoes_propostos: numero(l.cartoes_propostos),
      modelos: Array.isArray(l.modelos) ? (l.modelos as unknown[]).map(String) : [],
    }))
    .sort((a, b) => b.custo_usd_cents - a.custo_usd_cents || b.mensagens - a.mensagens);
  const ferramentas = ((f.data ?? []) as Record<string, unknown>[])
    .map((l) => ({ ferramenta: String(l.ferramenta), chamadas: numero(l.chamadas), organizacoes: numero(l.organizacoes) }))
    .sort((a, b) => b.chamadas - a.chamadas);
  const cartoes = ((c.data ?? []) as Record<string, unknown>[])
    .map((l) => ({
      capacidade: String(l.capacidade),
      propostos: numero(l.propostos),
      executados: numero(l.executados),
      recusados: numero(l.recusados),
      falharam: numero(l.falharam),
      expirados: numero(l.expirados),
    }))
    .sort((a, b) => b.propostos - a.propostos);
  return { organizacoes, ferramentas, cartoes };
}
