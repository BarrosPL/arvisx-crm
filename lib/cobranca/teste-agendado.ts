/**
 * AS DATAS DO TESTE GRÁTIS escolhidas pelo dono da instalação (migration 9853).
 *
 * Regras puras (sem banco nem relógio: `agora` é injetado) usadas pela rota
 * `assinatura/teste`, e a materialização do agendamento chamada pelo cron
 * `cobranca` antes da régua.
 *
 *  - início: de ontem (o fuso de quem clicou pode estar atrás do servidor) até
 *    180 dias; início até agora = o teste começa na hora;
 *  - fim: depois do início e no futuro; sem fim, início + dias do plano;
 *  - duração: no máximo 90 dias (o teto de `cobranca_planos.trial_dias`).
 */
import type { SupabaseClient } from "@supabase/supabase-js";

import { logger } from "@/lib/logger";

const DIA_MS = 86_400_000;
export const TESTE_MAXIMO_DIAS = 90;
export const AGENDAMENTO_MAXIMO_DIAS = 180;

type Recusa = { ok: false; mensagem: string };

export function decidirDatasDoTeste(p: {
  agora: Date;
  inicio: Date;
  fim: Date | null;
  diasDoPlano: number;
}): { ok: true; inicio: Date; fim: Date; comecaJa: boolean } | Recusa {
  const t = p.agora.getTime();
  const ini = p.inicio.getTime();
  if (!Number.isFinite(ini) || ini < t - DIA_MS) return { ok: false, mensagem: "O início do teste não pode ser no passado." };
  if (ini > t + AGENDAMENTO_MAXIMO_DIAS * DIA_MS) {
    return { ok: false, mensagem: `O início do teste precisa estar nos próximos ${AGENDAMENTO_MAXIMO_DIAS} dias.` };
  }
  const comecaJa = ini <= t;
  // Começando agora, a conta dos dias parte de agora, não do início do dia escolhido.
  const base = comecaJa ? t : ini;
  let fim: number;
  if (p.fim) {
    fim = p.fim.getTime();
  } else {
    if (p.diasDoPlano <= 0) return { ok: false, mensagem: "Este plano não tem dias de teste: informe a data de fim." };
    fim = base + p.diasDoPlano * DIA_MS;
  }
  if (!Number.isFinite(fim) || fim <= base || fim <= t) return { ok: false, mensagem: "O fim do teste precisa ser depois do início." };
  if (fim - base > TESTE_MAXIMO_DIAS * DIA_MS) {
    return { ok: false, mensagem: `O teste pode durar no máximo ${TESTE_MAXIMO_DIAS} dias.` };
  }
  return { ok: true, inicio: new Date(base), fim: new Date(fim), comecaJa };
}

export function validarNovoFimDoTeste(p: { agora: Date; inicioDoTeste: Date; fim: Date }): { ok: true } | Recusa {
  const fim = p.fim.getTime();
  if (!Number.isFinite(fim) || fim <= p.agora.getTime()) return { ok: false, mensagem: "O fim do teste precisa estar no futuro." };
  if (fim - p.inicioDoTeste.getTime() > TESTE_MAXIMO_DIAS * DIA_MS) {
    return { ok: false, mensagem: `O teste pode durar no máximo ${TESTE_MAXIMO_DIAS} dias desde que começou.` };
  }
  return { ok: true };
}

export type DesfechoDoAgendamento = "iniciado" | "ja_tinha_assinatura" | "plano_arquivado";

export interface TesteIniciado {
  organization_id: string;
  plano_id: string;
  trial_ate: string;
  desfecho: DesfechoDoAgendamento;
}

/**
 * Cria a assinatura `trial` de cada agendamento cujo início chegou. Nunca
 * lança: a falha vira log e a rodada da cobrança segue (o agendamento fica
 * para a próxima hora, porque a função só apaga o que materializou).
 */
export async function iniciarTestesAgendados(admin: SupabaseClient, agora: Date = new Date()): Promise<TesteIniciado[]> {
  try {
    const { data, error } = await admin.rpc("fn_cobranca_iniciar_testes_agendados", { p_agora: agora.toISOString() });
    if (error) {
      logger.error("cobranca.testes_agendados_falhou", { erro: error.code ?? error.message });
      return [];
    }
    return (Array.isArray(data) ? data : []) as TesteIniciado[];
  } catch (e) {
    logger.error("cobranca.testes_agendados_falhou", { erro: e instanceof Error ? e.message : "desconhecido" });
    return [];
  }
}
