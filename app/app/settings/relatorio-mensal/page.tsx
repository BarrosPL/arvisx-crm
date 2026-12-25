import type { Metadata } from "next";
import { redirect } from "next/navigation";

import { CabecalhoDaSubTela } from "@/components/settings/CabecalhoDaSubTela";
import { requireAuth, resolveActiveOrg } from "@/lib/auth/server";
import { ROLE_RANK } from "@/lib/auth/types";
import { traduzir } from "@/lib/i18n/dicionario";
import { lerConfiguracaoDoRelatorioMensal } from "@/lib/relatorio-mensal/configuracao";
import { createClient } from "@/lib/supabase/server";

import { FormularioDoRelatorioMensal } from "./_form";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Relatório mensal" };

/**
 * Configurações › Relatório mensal: ligar/desligar, quem recebe por e-mail
 * além dos administradores e o resumo no WhatsApp. Manager vê; admin muda (a
 * rota `PUT /api/v1/settings/relatorio-mensal` é quem decide).
 */
export default async function ConfiguracaoDoRelatorioMensalPage() {
  const user = await requireAuth();
  const activeOrg = await resolveActiveOrg(user);
  if (!activeOrg) redirect("/app");
  if (ROLE_RANK[activeOrg.role] < ROLE_RANK.manager) redirect("/403");
  const t = (texto: string) => traduzir(texto, user.idioma);
  const db = await createClient();
  const inicial = await lerConfiguracaoDoRelatorioMensal(db, activeOrg.orgId);
  const { data: aviso } = await db
    .from("config_aviso_de_caso")
    .select("channel_session_id, telefone_destino, destino_jid")
    .eq("organization_id", activeOrg.orgId)
    .maybeSingle();
  const temNumero = !!(aviso as { channel_session_id: string | null } | null)?.channel_session_id &&
    !!((aviso as { telefone_destino: string | null } | null)?.telefone_destino ?? (aviso as { destino_jid: string | null } | null)?.destino_jid);

  return (
    <div className="space-y-4">
      <CabecalhoDaSubTela titulo={t("Envio do relatório mensal")} idioma={user.idioma}>
        <p className="text-sm text-text-muted">
          {t("No 1º dia útil de cada mês, o resultado do mês anterior (atendimentos da IA, tempo de resposta, agendamentos e vendas) vai por e-mail a quem administra a empresa.")}
        </p>
      </CabecalhoDaSubTela>
      <FormularioDoRelatorioMensal inicial={inicial} podeEditar={ROLE_RANK[activeOrg.role] >= ROLE_RANK.admin} temNumeroNoWhatsApp={temNumero} />
    </div>
  );
}
