/**
 * A LEITURA do painel de vendas (`/api/v1/reports/painel-de-vendas`), num
 * lugar só, para dois leitores: a rota (client de SESSÃO, a RLS recorta) e o
 * relatório mensal (client de serviço no cron, a organização vai escrita em
 * cada consulta). A conta é de `montarPainelDeVendas`; aqui só se lê.
 *
 *  1. negócios ganhos e perdidos fechados na janela (paginado);
 *  2. vendas registradas com DATA no período;
 *  3. o negócio de cada venda registrada (funil, tags, título);
 *  4. quais ganhos da janela têm venda registrada (de qualquer data), para não
 *     contar a mesma venda duas vezes.
 *
 * O erro SOBE (`{ erro }`): engolir transformaria falha de leitura em "não
 * houve venda".
 */
import type { SupabaseClient } from "@supabase/supabase-js";

import type { JanelaDoRelatorio } from "@/lib/relatorios/janela";
import {
  montarPainelDeVendas,
  type NegocioDaVenda,
  type NegocioDoPainel,
  type PainelDeVendas,
  type VendaRegistradaDoPainel,
} from "@/lib/relatorios/painel-de-vendas";
import { lerPaginado } from "@/lib/supabase/pagina";

/** Quantos ids entram em cada `.in(...)`: a URL do PostgREST não cresce sem teto. */
const LOTE = 200;

export async function lerVendasDoPeriodo(
  db: SupabaseClient,
  p: {
    orgId: string;
    /** Datas AAAA-MM-DD na parede da organização, inclusivas. */
    de: string;
    ate: string;
    janela: JanelaDoRelatorio;
    moedaDaOrganizacao: string;
    filtro?: { pipeline_id: string | null; tag: string | null };
  },
): Promise<{ painel: PainelDeVendas; truncado: boolean } | { erro: string }> {
  // Deskcomm 1.160 (upstream): o ganho só conta sem venda registrada em QUALQUER
  // data. Uma linha por negócio no embed, para o teto de linhas do PostgREST
  // não esconder a venda de outro negócio.
  type NegocioDaConsulta = NegocioDoPainel & { vendas_registradas: { id: string }[] };
  const leitura = await lerPaginado<NegocioDaConsulta>(async (inicio, fim, contar) => {
    const { data, error, count } = await db
      .from("crm_leads")
      .select(
        "id, status, closed_at, value_cents, currency, pipeline_id, tags, contact_id, title, owner_user_id, lost_reason, vendas_registradas(id)",
        contar ? { count: "exact" } : undefined,
      )
      .eq("organization_id", p.orgId)
      .eq("vendas_registradas.organization_id", p.orgId)
      .limit(1, { referencedTable: "vendas_registradas" })
      .in("status", ["won", "lost"])
      .gte("closed_at", p.janela.from)
      .lt("closed_at", p.janela.to)
      .order("closed_at", { ascending: false })
      .order("id", { ascending: true })
      .range(inicio, fim);
    return { data: (data ?? []) as NegocioDaConsulta[], error, count: count ?? null };
  });
  if (leitura.erro) return { erro: leitura.erro };

  const registradas = await lerPaginado<VendaRegistradaDoPainel>(async (inicio, fim, contar) => {
    const { data, error, count } = await db
      .from("vendas_registradas")
      .select("id, lead_id, contact_id, valor_cents, currency, data, tags, created_by", contar ? { count: "exact" } : undefined)
      .eq("organization_id", p.orgId)
      .gte("data", p.de)
      .lte("data", p.ate)
      .order("data", { ascending: false })
      .order("id", { ascending: true })
      .range(inicio, fim);
    return { data: (data ?? []) as VendaRegistradaDoPainel[], error, count: count ?? null };
  });
  if (registradas.erro) return { erro: registradas.erro };

  const negociosDasVendas = new Map<string, NegocioDaVenda>();
  const idsDosNegocios = [...new Set(registradas.linhas.map((v) => v.lead_id).filter((id): id is string => !!id))];
  for (let i = 0; i < idsDosNegocios.length; i += LOTE) {
    const { data, error } = await db
      .from("crm_leads")
      .select("id, pipeline_id, tags, title, contact_id")
      .eq("organization_id", p.orgId)
      .in("id", idsDosNegocios.slice(i, i + LOTE));
    if (error) return { erro: error.message };
    for (const n of (data ?? []) as Array<NegocioDaVenda & { id: string }>) negociosDasVendas.set(n.id, n);
  }

  const comVendaRegistrada = new Set<string>();
  for (const negocio of leitura.linhas) {
    if (negocio.status === "won" && negocio.id && negocio.vendas_registradas.length > 0) {
      comVendaRegistrada.add(negocio.id);
    }
  }

  const painel = montarPainelDeVendas({
    negocios: leitura.linhas,
    janela: p.janela,
    moedaDaOrganizacao: p.moedaDaOrganizacao,
    filtro: p.filtro ?? { pipeline_id: null, tag: null },
    vendasRegistradas: registradas.linhas,
    negociosDasVendas,
    negociosComVendaRegistrada: comVendaRegistrada,
  });
  return { painel, truncado: leitura.truncado || registradas.truncado };
}
