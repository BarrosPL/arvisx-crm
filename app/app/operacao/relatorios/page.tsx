import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";

import { requireAuth, resolveActiveOrg } from "@/lib/auth/server";
import { ROLE_RANK } from "@/lib/auth/types";
import { traduzir } from "@/lib/i18n/dicionario";
import { diaNoFuso, diaValido, horaCurtaNoFuso } from "@/lib/operacao/regras";
import { contextoDaOrganizacao, TABELA_DOS_RELATORIOS } from "@/lib/operacao/relatorio-diario";
import type { ContagemPorCanal } from "@/lib/operacao/tipos";
import { createClient } from "@/lib/supabase/server";

import { ConfiguracaoDaOperacao } from "./_components/ConfiguracaoDaOperacao";
import { PainelDosRelatorios } from "./_components/PainelDosRelatorios";

import { CartaoDoPainel } from "@/components/painel";

import { TABELA_LISTA_NO_CELULAR } from "@/components/area/lista-no-celular";
export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Relatórios do dia" };
const RELATORIOS_POR_PAGINA = 120;

/**
 * Os relatórios diários salvos (manager+, a mesma régua da RLS da tabela: o
 * relatório reúne as conversas da equipe inteira). Um por dia, o mais novo em
 * cima; o administrador ajusta aqui as etiquetas e a hora do relatório.
 */
export default async function RelatoriosPage({
  searchParams,
}: {
  searchParams: Promise<{ antes?: string | string[] }>;
}) {
  const user = await requireAuth();
  const activeOrg = await resolveActiveOrg(user);
  if (!activeOrg) redirect("/app");
  if (ROLE_RANK[activeOrg.role] < ROLE_RANK.manager) redirect("/403");
  const t = (texto: string) => traduzir(texto, user.idioma);

  const db = await createClient();
  const ctx = await contextoDaOrganizacao(db, activeOrg.orgId);
  const { antes } = await searchParams;
  const cursor = typeof antes === "string" && diaValido(antes) ? antes : null;
  const consulta = db
    .from(TABELA_DOS_RELATORIOS)
    .select("id, dia, gerado_em, gerado_por, novas:conteudo->contadores->novas, com_entrada:conteudo->contadores->com_entrada")
    .eq("organization_id", activeOrg.orgId);
  if (cursor) consulta.lt("dia", cursor);
  const { data, error } = await consulta
    .order("dia", { ascending: false })
    .limit(RELATORIOS_POR_PAGINA + 1);
  const linhas = (data ?? []).slice(0, RELATORIOS_POR_PAGINA) as unknown as Array<{
    id: string;
    dia: string;
    gerado_em: string;
    gerado_por: "cron" | "usuario";
    novas: ContagemPorCanal | null;
    com_entrada: ContagemPorCanal | null;
  }>;
  const proximoCursor = data && data.length > RELATORIOS_POR_PAGINA ? linhas.at(-1)?.dia : null;

  // Os números do topo saem destas MESMAS linhas (somadas aqui, nada de consulta nova).
  const automaticos = linhas.filter((l) => l.gerado_por === "cron").length;
  const maisAntigo = linhas.at(-1)?.dia;
  const diasDaJanela = maisAntigo
    ? Math.max(
        1,
        Math.round(
          (Date.parse(diaNoFuso(new Date(), ctx.fuso)) - Date.parse(maisAntigo)) / 86_400_000,
        ) + 1,
      )
    : 0;

  return (
    <div className="flex h-full flex-col gap-4 overflow-y-auto">
      <header className="flex flex-wrap items-end gap-3">
        <div className="mr-auto min-w-0">
          <h1 className="text-2xl font-semibold tracking-tight lg:text-4xl lg:leading-[1.05]">
            {t("Relatórios do dia")}
          </h1>
          <p className="text-sm text-text-muted">
            {t(
              "Um relatório por dia, salvo automaticamente na hora marcada. Abra um dia para ver quem foi atendido, o que foi pedido e o que ficou pendente.",
            )}
          </p>
        </div>
        <Link
          href="/app/operacao"
          className="inline-flex min-h-11 items-center rounded-md border border-border px-3 text-sm lg:min-h-9"
        >
          {t("Operação do dia")}
        </Link>
      </header>

      {error && (
        <p className="text-sm text-red-500">{t("Não deu para carregar os relatórios agora.")}</p>
      )}

      {linhas.length > 0 && (
        <PainelDosRelatorios
          linhas={[...linhas].reverse().map((l) => ({
            dia: l.dia,
            novas: l.novas?.total ?? null,
            comEntrada: l.com_entrada?.total ?? null,
          }))}
          automaticos={automaticos}
          diasDaJanela={diasDaJanela}
        />
      )}

      <CartaoDoPainel titulo={t("Relatórios")}>
        {linhas.length === 0 ? (
          <p className="px-4 py-6 text-center text-sm text-text-muted">
            {t(
              "Nenhum relatório salvo ainda. O primeiro sai sozinho na hora marcada, ou pelo botão Gerar relatório agora.",
            )}
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table
              className={`w-full min-w-[40rem] text-sm max-lg:min-w-0 ${TABELA_LISTA_NO_CELULAR}`}
              data-testid="relatorios-lista"
            >
              <thead className="text-left text-xs text-text-muted">
                <tr className="border-b border-border">
                  <th className="px-3 py-2 font-medium">{t("Dia")}</th>
                  <th className="px-3 py-2 font-medium">{t("Gerado às")}</th>
                  <th className="px-3 py-2 font-medium">{t("Origem")}</th>
                  <th className="px-3 py-2 text-right font-medium">{t("Conversas novas")}</th>
                  <th className="px-3 py-2 text-right font-medium">
                    {t("Com mensagem do cliente")}
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {linhas.map((l) => (
                  <tr key={l.id}>
                    <td className="px-3 py-2">
                      <Link
                        href={`/app/operacao/relatorios/${l.dia}`}
                        className="font-medium text-primary hover:underline"
                      >
                        {l.dia}
                      </Link>
                    </td>
                    <td className="px-3 py-2 tabular-nums">
                      {horaCurtaNoFuso(l.gerado_em, ctx.fuso)}
                    </td>
                    <td className="px-3 py-2 text-xs">
                      {l.gerado_por === "cron" ? t("Automático") : t("Gerado por uma pessoa")}
                    </td>
                    <td className="px-3 py-2 tabular-nums lg:text-right">
                      {l.novas?.total ?? t("não registrado")}
                    </td>
                    <td className="px-3 py-2 tabular-nums lg:text-right">
                      {l.com_entrada?.total ?? t("não registrado")}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </CartaoDoPainel>

      {(cursor || proximoCursor) && (
        <nav aria-label={t("Paginação")} className="flex flex-wrap items-center justify-end gap-2">
          {cursor && (
            <Link href="/app/operacao/relatorios" className="rounded-md border border-border px-3 py-2 text-sm">
              {t("Mais recentes")}
            </Link>
          )}
          {proximoCursor && (
            <Link href={`/app/operacao/relatorios?antes=${proximoCursor}`} className="rounded-md border border-border px-3 py-2 text-sm">
              {t("Próxima página")}
            </Link>
          )}
        </nav>
      )}

      {ROLE_RANK[activeOrg.role] >= ROLE_RANK.admin && (
        <ConfiguracaoDaOperacao inicial={ctx.config} />
      )}
    </div>
  );
}
