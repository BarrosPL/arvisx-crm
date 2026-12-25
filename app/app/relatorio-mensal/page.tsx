import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";

import { CartaoDoPainel } from "@/components/painel";
import { requireAuth, resolveActiveOrg } from "@/lib/auth/server";
import { ROLE_RANK } from "@/lib/auth/types";
import { traduzir } from "@/lib/i18n/dicionario";
import { TABELA_DOS_RELATORIOS_MENSAIS } from "@/lib/relatorio-mensal/gerar";
import { nomeDoMes } from "@/lib/relatorio-mensal/texto";
import { lerRelatorioDoMes } from "@/lib/relatorio-mensal/tipos";
import { createClient } from "@/lib/supabase/server";

import { ConteudoDoRelatorioMensal } from "./_components/ConteudoDoRelatorioMensal";
import { GerarRelatorioMensal } from "./_components/GerarRelatorioMensal";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Relatório mensal" };

/**
 * Os relatórios mensais salvos (manager+, a régua da RLS de
 * `relatorios_mensais`). O mais recente aberto em cima; os outros meses em
 * lista. O mesmo conteúdo vai por e-mail no 1º dia útil do mês.
 */
export default async function RelatorioMensalPage() {
  const user = await requireAuth();
  const activeOrg = await resolveActiveOrg(user);
  if (!activeOrg) redirect("/app");
  if (ROLE_RANK[activeOrg.role] < ROLE_RANK.manager) redirect("/403");
  const t = (texto: string) => traduzir(texto, user.idioma);

  const db = await createClient();
  const { data, error } = await db
    .from(TABELA_DOS_RELATORIOS_MENSAIS)
    .select("id, mes, gerado_em, gerado_por, conteudo, email_enviado_em, email_destinatarios, whatsapp_enviado_em")
    .eq("organization_id", activeOrg.orgId)
    .order("mes", { ascending: false })
    .limit(24);
  const linhas = (data ?? []) as Array<{
    id: string;
    mes: string;
    gerado_em: string;
    gerado_por: "cron" | "usuario";
    conteudo: unknown;
    email_enviado_em: string | null;
    email_destinatarios: number;
    whatsapp_enviado_em: string | null;
  }>;
  const recente = linhas[0] ? lerRelatorioDoMes(linhas[0].conteudo) : null;

  return (
    <div className="flex h-full flex-col gap-4 overflow-y-auto">
      <header className="flex flex-wrap items-end gap-3">
        <div className="mr-auto min-w-0">
          <h1 className="text-2xl font-semibold tracking-tight lg:text-4xl lg:leading-[1.05]">{t("Relatório mensal")}</h1>
          <p className="text-sm text-text-muted">
            {t("No 1º dia útil de cada mês, o resultado do mês anterior chega por e-mail a quem administra a empresa. Aqui ficam todos os meses.")}
          </p>
        </div>
        <Link
          href="/app/settings/relatorio-mensal"
          className="inline-flex min-h-11 items-center rounded-md border border-border px-3 text-sm lg:min-h-9"
        >
          {t("Configurar envio")}
        </Link>
        <GerarRelatorioMensal podeEnviar={ROLE_RANK[activeOrg.role] >= ROLE_RANK.admin} />
      </header>

      {error && <p className="text-sm text-red-500">{t("Não deu para carregar os relatórios agora.")}</p>}

      {recente && <ConteudoDoRelatorioMensal relatorio={recente} idioma={user.idioma} t={t} />}

      <CartaoDoPainel titulo={t("Meses")}>
        {linhas.length === 0 ? (
          <p className="px-4 py-6 text-center text-sm text-text-muted">
            {t("Nenhum relatório ainda. O primeiro sai sozinho no 1º dia útil do mês, ou pelo botão Gerar relatório do último mês.")}
          </p>
        ) : (
          <ul className="divide-y divide-border" data-testid="relatorios-mensais-lista">
            {linhas.map((l) => (
              <li key={l.id} className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 text-sm">
                <Link href={`/app/relatorio-mensal/${l.mes.slice(0, 7)}`} className="font-medium text-primary hover:underline">
                  {nomeDoMes(l.mes.slice(0, 7), user.idioma)}
                </Link>
                <span className="text-xs text-text-muted">
                  {l.email_enviado_em
                    ? t("Enviado por e-mail a {n} pessoa(s)").replace("{n}", String(l.email_destinatarios))
                    : t("Não enviado por e-mail")}
                  {l.whatsapp_enviado_em ? ` · ${t("resumo no WhatsApp")}` : ""}
                </span>
              </li>
            ))}
          </ul>
        )}
      </CartaoDoPainel>
    </div>
  );
}
