/**
 * O RELATÓRIO MENSAL AO CLIENTE (migration 9856) — de hora em hora, pelo
 * scheduler.
 *
 * Cada rodada pergunta, por organização operante e com o relatório ligado,
 * `mesParaGerar` (`lib/relatorio-mensal/periodo.ts`): é o 1º dia útil do mês na
 * parede DELA, já passou das 8h, e o mês anterior ainda não tem relatório? Se a
 * instalação estava parada nessa hora, o relatório sai na primeira rodada de pé
 * do mesmo mês. Gera, grava (`on conflict do nothing`) e SÓ quem gravou envia —
 * duas rodadas ou duas réplicas nunca mandam dois e-mails.
 *
 * Audita só quando houve efeito: uma `relatorio_mensal.gerado` por relatório
 * gravado, com o mês e a entrega (contagens, nunca endereço).
 */
import { randomUUID } from "node:crypto";

import type { NextRequest } from "next/server";

import { fail, ok } from "@/lib/api/wrappers";
import { audit } from "@/lib/audit";
import { autorizaCron } from "@/lib/auth/cron-auth";
import { normalizarIdioma } from "@/lib/i18n/idiomas";
import { logger } from "@/lib/logger";
import { MOEDA_PADRAO } from "@/lib/money";
import { ehOperante, STATUS_OPERANTE } from "@/lib/organizacao/operante";
import { lerConfiguracaoDoRelatorioMensal } from "@/lib/relatorio-mensal/configuracao";
import { enviarRelatorioMensal } from "@/lib/relatorio-mensal/enviar";
import { gravarRelatorioMensal, montarRelatorioDoMes, TABELA_DOS_RELATORIOS_MENSAIS } from "@/lib/relatorio-mensal/gerar";
import { mesAnterior, mesParaGerar } from "@/lib/relatorio-mensal/periodo";
import { diaNoFuso } from "@/lib/operacao/regras";
import { createAdminClient } from "@/lib/supabase/admin";
import { fusoUtilizavel } from "@/lib/tempo/fusos";

export const dynamic = "force-dynamic";

const TETO_DE_ORGANIZACOES = 1000;
/** Quantos relatórios uma rodada gera. O resto fica para a próxima hora. */
const TETO_DE_GERACOES = 20;

async function handle(req: NextRequest): Promise<Response> {
  const requestId = randomUUID();
  if (!autorizaCron(req)) return fail("forbidden", "Cron secret missing or invalid.", 403, { requestId });

  const admin = createAdminClient();
  const { data, error } = await admin
    .from("organizations")
    .select("id, status, timezone, locale, currency")
    .eq("status", STATUS_OPERANTE)
    .order("id", { ascending: true })
    .limit(TETO_DE_ORGANIZACOES);
  if (error) {
    logger.error("[relatorio-mensal] organizações não lidas", { error: error.message, requestId });
    return fail("internal_error", "Falha ao ler organizações.", 500, { requestId });
  }

  const agora = new Date();
  const orgs = ((data ?? []) as Array<{ id: string; status: string | null; timezone: string | null; locale: string | null; currency: string | null }>)
    .filter((o) => ehOperante(o.status))
    .map((o) => ({ ...o, fuso: fusoUtilizavel(o.timezone) }));

  // Os relatórios que já existem do mês anterior de cada organização (o mês no fuso dela).
  const existentes = new Set<string>();
  for (let i = 0; i < orgs.length; i += 200) {
    const lote = orgs.slice(i, i + 200);
    const meses = [...new Set(lote.map((o) => `${mesAnterior(diaNoFuso(agora, o.fuso).slice(0, 7))}-01`))];
    const { data: linhas, error: erroExistentes } = await admin
      .from(TABELA_DOS_RELATORIOS_MENSAIS)
      .select("organization_id, mes")
      .in("organization_id", lote.map((o) => o.id))
      .in("mes", meses);
    if (erroExistentes) {
      logger.error("[relatorio-mensal] relatórios existentes não lidos", { error: erroExistentes.message, requestId });
      return fail("internal_error", "Falha ao ler relatórios.", 500, { requestId });
    }
    for (const r of (linhas ?? []) as Array<{ organization_id: string; mes: string }>) existentes.add(`${r.organization_id}:${r.mes.slice(0, 7)}`);
  }

  let gerados = 0;
  let tentativas = 0;
  const desfechos: Record<string, number> = {};
  const contar = (k: string) => {
    desfechos[k] = (desfechos[k] ?? 0) + 1;
  };

  for (const org of orgs) {
    const mes = mesParaGerar({ agora, fuso: org.fuso, existe: (m) => existentes.has(`${org.id}:${m}`) });
    if (!mes) continue;
    if (tentativas >= TETO_DE_GERACOES) {
      contar("adiado_pelo_teto");
      continue;
    }
    tentativas += 1;
    try {
      const config = await lerConfiguracaoDoRelatorioMensal(admin, org.id);
      if (!config.ligado) {
        contar("desligado");
        continue;
      }
      const conteudo = await montarRelatorioDoMes(admin, {
        orgId: org.id,
        mes,
        fuso: org.fuso,
        moeda: org.currency?.trim() || MOEDA_PADRAO,
      });
      const r = await gravarRelatorioMensal(admin, { orgId: org.id, conteudo, geradoPor: "cron", substituir: false });
      // Só quem gravou envia e audita: gravar é o efeito (a linha única do mês).
      if (r.gravou && r.id) {
        gerados += 1;
        const entrega = await enviarRelatorioMensal(admin, {
          orgId: org.id,
          idioma: normalizarIdioma(org.locale),
          relatorioId: r.id,
          conteudo,
          config,
        });
        contar(entrega.erro ? "gerado_com_falha_no_envio" : "gerado");
        void audit({
          action: "relatorio_mensal.gerado",
          organizationId: org.id,
          actorUserId: null,
          bypassedRls: true,
          resourceType: "relatorio_mensal",
          resourceId: r.id,
          requestId,
          metadata: { mes, gerado_por: "cron", emails: entrega.emails, whatsapp: entrega.whatsapp, erro: entrega.erro },
        });
      } else {
        contar("ja_gravado_por_outra_rodada");
      }
    } catch (err) {
      // Uma organização com defeito não pode derrubar o relatório das outras.
      contar("erro");
      logger.error("[relatorio-mensal] geração falhou", {
        organization_id: org.id,
        mes,
        error: err instanceof Error ? err.message : String(err),
        requestId,
      });
    }
  }

  return ok({ organizacoes: orgs.length, gerados, desfechos }, { requestId });
}

export const GET = handle;
export const POST = handle;
