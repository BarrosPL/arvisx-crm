import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";

import { requireAuth, resolveActiveOrg } from "@/lib/auth/server";
import { ROLE_RANK } from "@/lib/auth/types";
import { traduzir } from "@/lib/i18n/dicionario";
import { TABELA_DOS_RELATORIOS_MENSAIS } from "@/lib/relatorio-mensal/gerar";
import { lerRelatorioDoMes } from "@/lib/relatorio-mensal/tipos";
import { createClient } from "@/lib/supabase/server";

import { ConteudoDoRelatorioMensal } from "../_components/ConteudoDoRelatorioMensal";
import { GerarRelatorioMensal } from "../_components/GerarRelatorioMensal";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Relatório mensal" };

/** Um mês do relatório mensal — o endereço do botão do e-mail (`/app/relatorio-mensal/AAAA-MM`). */
export default async function RelatorioDoMesPage({ params }: { params: Promise<{ mes: string }> }) {
  const { mes } = await params;
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(mes)) notFound();
  const user = await requireAuth();
  const activeOrg = await resolveActiveOrg(user);
  if (!activeOrg) redirect("/app");
  if (ROLE_RANK[activeOrg.role] < ROLE_RANK.manager) redirect("/403");
  const t = (texto: string) => traduzir(texto, user.idioma);

  const db = await createClient();
  const { data } = await db
    .from(TABELA_DOS_RELATORIOS_MENSAIS)
    .select("conteudo")
    .eq("organization_id", activeOrg.orgId)
    .eq("mes", `${mes}-01`)
    .maybeSingle();
  const relatorio = data ? lerRelatorioDoMes((data as { conteudo: unknown }).conteudo) : null;

  return (
    <div className="flex h-full flex-col gap-4 overflow-y-auto">
      <header className="flex flex-wrap items-end gap-3">
        <div className="mr-auto min-w-0">
          <Link href="/app/relatorio-mensal" className="text-sm text-primary hover:underline">
            {t("Relatório mensal")}
          </Link>
        </div>
        <GerarRelatorioMensal mes={mes} podeEnviar={ROLE_RANK[activeOrg.role] >= ROLE_RANK.admin} />
      </header>
      {relatorio ? (
        <ConteudoDoRelatorioMensal relatorio={relatorio} idioma={user.idioma} t={t} />
      ) : (
        <p className="text-sm text-text-muted">{t("Este mês ainda não tem relatório. Use Gerar de novo para criar agora.")}</p>
      )}
    </div>
  );
}
