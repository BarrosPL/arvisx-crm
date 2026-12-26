/**
 * GERAR o relatório do mês (servidor; client de serviço, a organização vai
 * escrita em cada consulta). As fontes são as dos painéis:
 *  - `fn_relatorio_mensal_numeros` (migration 9856): IA, 1ª resposta, fora do
 *    horário, contatos novos e agendamentos, com as réguas do `fn_atrito_metrics`
 *    (`sent_via = 'ai'`), do quadro de contatos novos e da agenda;
 *  - `lerVendasDoPeriodo` + `montarPainelDeVendas`: a MESMA leitura do painel de
 *    vendas (Desempenho), só na moeda da organização.
 * O mês anterior é medido junto, com as mesmas réguas — a comparação nunca
 * mistura duas versões da conta.
 */
import type { SupabaseClient } from "@supabase/supabase-js";

import { lerVendasDoPeriodo } from "@/lib/relatorios/ler-vendas-do-periodo";

import { janelaDoMes, mesAnterior } from "./periodo";
import { numerosDe, VERSAO_DO_RELATORIO_MENSAL, type NumerosDoMes, type RelatorioDoMes } from "./tipos";

export const TABELA_DOS_RELATORIOS_MENSAIS = "relatorios_mensais";

interface JanelaDaEquipe {
  fuso: string;
  janelas: Array<{ dow: number; start: string; end: string }>;
}

/**
 * O horário da equipe = a união das janelas das filas de atendimento que têm
 * horário (Equipe › fila › horário). Nenhuma fila com horário → `null`, e o
 * número "fora do horário" sai como SEM DADO.
 */
export async function lerHorarioDaEquipe(admin: SupabaseClient, orgId: string): Promise<JanelaDaEquipe | null> {
  const { data, error } = await admin.from("attendant_sectors").select("schedule").eq("organization_id", orgId);
  if (error) throw new Error(`horário da equipe ilegível (${error.code ?? "sem_codigo"})`);
  let fuso: string | null = null;
  const janelas: JanelaDaEquipe["janelas"] = [];
  for (const linha of (data ?? []) as Array<{ schedule: unknown }>) {
    const s = linha.schedule as { timezone?: unknown; windows?: unknown } | null;
    if (!s || !Array.isArray(s.windows) || s.windows.length === 0) continue;
    const tz = typeof s.timezone === "string" && s.timezone ? s.timezone : "America/Sao_Paulo";
    if (fuso !== null && tz !== fuso) continue; // uma régua de fuso só: as filas de outro fuso ficam fora
    fuso = tz;
    for (const w of s.windows as Array<Record<string, unknown>>) {
      if (typeof w.dow === "number" && typeof w.start === "string" && typeof w.end === "string") {
        janelas.push({ dow: w.dow, start: w.start, end: w.end });
      }
    }
  }
  return fuso !== null && janelas.length > 0 ? { fuso, janelas } : null;
}

export async function numerosDoMes(
  admin: SupabaseClient,
  p: { orgId: string; mes: string; fuso: string; moeda: string; horario: JanelaDaEquipe | null },
): Promise<NumerosDoMes> {
  const janela = janelaDoMes(p.mes, p.fuso);
  const { data, error } = await admin.rpc("fn_relatorio_mensal_numeros", {
    p_org: p.orgId,
    p_from: janela.from,
    p_to: janela.to,
    p_fuso: p.horario?.fuso ?? p.fuso,
    p_janelas: p.horario?.janelas ?? null,
  });
  if (error) throw new Error(`números do mês ilegíveis (${error.code ?? error.message})`);
  const vendas = await lerVendasDoPeriodo(admin, {
    orgId: p.orgId,
    de: janela.de,
    ate: janela.ate,
    janela,
    moedaDaOrganizacao: p.moeda,
  });
  if ("erro" in vendas) throw new Error(`vendas do mês ilegíveis (${vendas.erro})`);
  return numerosDe({
    ...(data as Record<string, unknown> | null),
    vendas: vendas.painel.vendas,
    vendido_centavos: vendas.painel.vendido_centavos,
    negocios_ganhos: vendas.painel.negocios_ganhos,
  });
}

export async function montarRelatorioDoMes(
  admin: SupabaseClient,
  p: { orgId: string; mes: string; fuso: string; moeda: string },
): Promise<RelatorioDoMes> {
  const horario = await lerHorarioDaEquipe(admin, p.orgId);
  const [atual, anterior] = await Promise.all([
    numerosDoMes(admin, { ...p, horario }),
    numerosDoMes(admin, { ...p, mes: mesAnterior(p.mes), horario }),
  ]);
  return { versao: VERSAO_DO_RELATORIO_MENSAL, mes: p.mes, fuso: p.fuso, moeda: p.moeda, atual, anterior };
}

/**
 * Grava o relatório. Cron: `on conflict do nothing` (quem chega depois volta
 * `gravou: false` e NÃO envia). Botão "Gerar agora": regrava o mesmo mês por
 * cima (`substituir`), sem reenviar.
 */
export async function gravarRelatorioMensal(
  admin: SupabaseClient,
  p: { orgId: string; conteudo: RelatorioDoMes; geradoPor: "cron" | "usuario"; substituir: boolean },
): Promise<{ gravou: boolean; id: string | null }> {
  const linha = {
    organization_id: p.orgId,
    mes: `${p.conteudo.mes}-01`,
    fuso: p.conteudo.fuso,
    gerado_por: p.geradoPor,
    gerado_em: new Date().toISOString(),
    conteudo: p.conteudo,
  };
  // Nome LITERAL de propósito: a cerca tests/invariants/on-conflict-aponta-para-constraint-real
  // só confere o onConflict contra a tabela de um `.from("...")` literal.
  const { data, error } = await admin
    .from("relatorios_mensais")
    .upsert(linha, { onConflict: "organization_id,mes", ignoreDuplicates: !p.substituir })
    .select("id");
  if (error) throw new Error(`relatório mensal não gravado (${error.code ?? error.message})`);
  const id = ((data ?? []) as Array<{ id: string }>)[0]?.id ?? null;
  return { gravou: id !== null, id };
}
