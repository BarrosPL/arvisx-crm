/**
 * ENVIAR o relatório do mês (migration 9854). Melhor esforço, sempre: o
 * relatório já está salvo e aparece na página; um e-mail que não sai vira log e
 * `envio_erro` na linha — nunca exceção.
 *
 *  - E-mail: aos administradores da organização + `emails_extras`, um por
 *    pessoa (ninguém vê os outros no "Para"), com `marcaDaSaida`.
 *  - WhatsApp (só com `whatsapp_ligado`): um resumo curto no número do Aviso
 *    no WhatsApp (`config_aviso_de_caso`), pelo MESMO caminho de envio dos
 *    avisos ao dono (`criarTransporteDoAviso` + pacing do canal).
 * O log não leva endereço nem número (dado pessoal).
 */
import type { SupabaseClient } from "@supabase/supabase-js";

import { marcaDaSaida } from "@/lib/branding/saida";
import { emailsDosAdmins } from "@/lib/cobranca/emails";
import { sendEmail } from "@/lib/email/roteador";
import { buildEmailDoRelatorioMensal } from "@/lib/email/templates/relatorio-mensal";
import { env } from "@/lib/env";
import { traduzir } from "@/lib/i18n/dicionario";
import type { Idioma } from "@/lib/i18n/idiomas";
import { logger } from "@/lib/logger";

import { lerConfiguracaoDoRelatorioMensal, type ConfiguracaoDoRelatorioMensal } from "./configuracao";
import { TABELA_DOS_RELATORIOS_MENSAIS } from "./gerar";
import { linhasDoRelatorio, nomeDoMes, resumoParaWhatsApp } from "./texto";
import type { RelatorioDoMes } from "./tipos";

const base = () => (env.NEXT_PUBLIC_APP_URL ?? "").replace(/\/+$/, "");

export const caminhoDoRelatorio = (mes: string) => `/app/relatorio-mensal/${mes}`;

export interface EntregaDoRelatorio {
  emails: number;
  whatsapp: boolean;
  erro: string | null;
}

async function enviarWhatsApp(admin: SupabaseClient, orgId: string, corpo: string): Promise<string | null> {
  const { data, error } = await admin
    .from("config_aviso_de_caso")
    .select("channel_session_id, telefone_destino, destino_jid")
    .eq("organization_id", orgId)
    .maybeSingle();
  if (error) return "config_ilegivel";
  const cfg = data as { channel_session_id: string | null; telefone_destino: string | null; destino_jid: string | null } | null;
  const destino = cfg?.telefone_destino ?? cfg?.destino_jid ?? null;
  if (!cfg?.channel_session_id || !destino) return "sem_numero_do_aviso";

  const { createSupabaseAvisoDb } = await import("@/lib/escalacao/aviso-ao-suporte");
  const { criarTransporteDoAviso } = await import("@/lib/escalacao/aviso-ao-suporte.handler");
  const { criarPacingDoCanal } = await import("@/lib/agent-engine/pacing/ledger-supabase");
  const db = createSupabaseAvisoDb(admin);
  const canal = await db.carregaCanal(orgId, cfg.channel_session_id);
  if (!canal || canal.archived_at || canal.desativado) return "canal_indisponivel";
  if (!canal.aceitaMensagemLivre) return "canal_nao_aceita_aviso_livre";
  if (canal.status !== "WORKING") return "canal_desconectado";
  const transporte = await criarTransporteDoAviso(admin as never);
  if (!(await transporte.configurado(orgId, canal))) return "transporte_ausente";
  const pacing = await criarPacingDoCanal(admin);
  const agora = new Date();
  if (!(await pacing.decide(orgId, cfg.channel_session_id, agora)).liberado) return "pacing";
  if (await db.destinoEhDaPropriaOrganizacao(orgId, destino)) return "destino_da_propria_organizacao";
  const to = await transporte.resolveDestino(orgId, canal, destino);
  if (!to) return "destino_invalido";
  await transporte.envia(orgId, canal, to, corpo);
  try {
    await pacing.registraEnvio(orgId, cfg.channel_session_id, agora);
  } catch {
    // O envio saiu; a contagem do pacing é melhor esforço.
  }
  return null;
}

export async function enviarRelatorioMensal(
  admin: SupabaseClient,
  p: { orgId: string; idioma: Idioma; relatorioId: string; conteudo: RelatorioDoMes; config?: ConfiguracaoDoRelatorioMensal },
): Promise<EntregaDoRelatorio> {
  const t = (s: string) => traduzir(s, p.idioma);
  const config = p.config ?? (await lerConfiguracaoDoRelatorioMensal(admin, p.orgId));
  const entrega: EntregaDoRelatorio = { emails: 0, whatsapp: false, erro: null };
  if (!config.ligado) return entrega;
  const link = `${base()}${caminhoDoRelatorio(p.conteudo.mes)}`;
  const erros: string[] = [];

  try {
    const admins = await emailsDosAdmins(admin, p.orgId);
    const para = [...new Set([...admins, ...config.emails_extras.map((e) => e.toLowerCase())])];
    if (para.length > 0) {
      const marca = await marcaDaSaida(p.orgId, { semMemo: true });
      const mes = nomeDoMes(p.conteudo.mes, p.idioma);
      const email = buildEmailDoRelatorioMensal({
        titulo: t("Seus resultados de {mes}").replace("{mes}", mes),
        introducao: t("O que a IA e a sua equipe entregaram no mês, comparado com o mês anterior."),
        linhas: linhasDoRelatorio(p.conteudo, p.idioma, t),
        marca,
        botao: { rotulo: t("Abrir o relatório completo"), href: link },
        rodape: t("Você recebe este relatório porque administra esta empresa ou foi incluído nos destinatários."),
        idioma: p.idioma,
      });
      for (const to of para) {
        const r = await sendEmail({
          to,
          subject: email.subject,
          html: email.html,
          text: email.text,
          fromName: marca.nome,
          tags: [{ name: "tipo", value: "relatorio_mensal" }],
        });
        if (r.ok) entrega.emails += 1;
        else logger.warn("relatorio_mensal.email_nao_saiu", { organization_id: p.orgId, erro: r.error ?? "desconhecido", via: r.via ?? null });
      }
      if (entrega.emails < para.length) erros.push("email_falhou");
    } else {
      erros.push("sem_destinatario");
    }
  } catch (e) {
    erros.push("email_falhou");
    logger.warn("relatorio_mensal.email_nao_saiu", { organization_id: p.orgId, erro: e instanceof Error ? e.message : "desconhecido" });
  }

  if (config.whatsapp_ligado) {
    try {
      const motivo = await enviarWhatsApp(admin, p.orgId, resumoParaWhatsApp(p.conteudo, p.idioma, t, link));
      if (motivo === null) entrega.whatsapp = true;
      else erros.push(`whatsapp:${motivo}`);
    } catch (e) {
      erros.push("whatsapp:falha_no_envio");
      logger.warn("relatorio_mensal.whatsapp_nao_saiu", { organization_id: p.orgId, causa: e instanceof Error ? e.name : "erro" });
    }
  }

  entrega.erro = erros.length > 0 ? erros.join(",") : null;
  const agora = new Date().toISOString();
  const { error } = await admin
    .from(TABELA_DOS_RELATORIOS_MENSAIS)
    .update({
      email_enviado_em: entrega.emails > 0 ? agora : null,
      email_destinatarios: entrega.emails,
      whatsapp_enviado_em: entrega.whatsapp ? agora : null,
      envio_erro: entrega.erro,
    })
    .eq("organization_id", p.orgId)
    .eq("id", p.relatorioId);
  if (error) logger.warn("relatorio_mensal.entrega_nao_gravada", { organization_id: p.orgId, erro: error.code ?? error.message });
  return entrega;
}
