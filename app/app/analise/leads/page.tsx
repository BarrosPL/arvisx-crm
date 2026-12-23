import Link from "next/link";
import { redirect } from "next/navigation";
import { z } from "zod";
import { traduzir } from "@/lib/i18n/dicionario";
import { tagDeIdioma } from "@/lib/i18n/datas";
import { requireAuth, resolveActiveOrg } from "@/lib/auth/server";
import { ROLE_RANK } from "@/lib/auth/types";
import { query } from "@/lib/db";
import { logger } from "@/lib/logger";
import { periodoDoAtalho } from "@/lib/relatorios/atalhos-de-periodo";
import { origemDoContatoSql, origens as chaves, type Origem } from "@/lib/relatorios/conversas-e-vendas";
import { fusoDoRelatorio, inicioDoDia, periodoPassaDoTeto, proximoDia } from "@/lib/relatorios/janela";
import { CabecalhoDaPagina } from "@/components/ui/cabecalho-da-pagina";

import { TABELA_LISTA_NO_CELULAR } from "@/components/area/lista-no-celular";
export const metadata = { title: "Leads por origem" };
export const dynamic = "force-dynamic";

const origens = {
  meta: "bg-info-bg text-info-fg",
  google: "bg-success-bg text-success-fg",
  outras: "bg-surface-elevated text-text-muted",
  sem_origem: "bg-warning-bg text-warning-fg",
};
const filtros = z.object({
  de: z.iso.date(),
  ate: z.iso.date(),
  origem: z.enum(["todas", ...chaves]).default("todas"),
  pagina: z.coerce.number().int().min(1).max(1_000_000).default(1),
}).refine(({ de, ate }) => de >= "1900-01-01" && ate <= "9998-12-31" && de <= ate && !periodoPassaDoTeto(de, ate));
const todasAsChaves = ["todas", ...chaves] as const;
const tamanho = 25;
// Desenho do protótipo (`#/analise/leads`): botão secundário, campo de data de
// 180px e 40px de altura, botão primário escuro.
const botaoSecundario =
  "inline-flex h-10 items-center justify-center rounded-md border border-border bg-surface px-4 text-sm font-semibold text-text hover:bg-surface-elevated";
const campoDeData = "h-10 w-[180px] rounded-md border border-border bg-surface px-3 text-sm font-normal text-text";
const base = "/app/analise/leads";
type Lead = {
  id: string;
  nome: string | null;
  criado_em: string;
  origem: Origem;
  fonte: string | null;
  campanha: string | null;
  anuncio: string | null;
  conjunto: string | null;
};
type Resposta = { totais: Partial<Record<Origem, number>>; leads: Lead[] };

export default async function LeadsPorOrigem({ searchParams }: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const user = await requireAuth();
  const t = (texto: string) => traduzir(texto, user.idioma);
  const rotulos = {
    todas: t("Todos os leads"),
    meta: "Meta Ads",
    google: "Google Ads",
    outras: t("Outras origens"),
    sem_origem: t("Sem rastreio"),
  };
  const org = await resolveActiveOrg(user);
  if (!org) redirect("/app");
  if (ROLE_RANK[org.role] < ROLE_RANK.manager) redirect("/403");

  const fuso = fusoDoRelatorio(org.timezone);
  const padrao = periodoDoAtalho("mes", new Date(), fuso);
  const validado = filtros.safeParse({ ...padrao, ...await searchParams });
  const { de, ate, origem, pagina } = validado.success
    ? validado.data
    : { ...padrao, origem: "todas" as const, pagina: 1 };

  let dados: Resposta | undefined;
  try {
    [dados] = await query<Resposta>(
      `with contatos as (
        select id, created_at as criado_em,
          coalesce(nullif(display_name, ''), nullif(name, '')) as nome,
          ${origemDoContatoSql} as origem,
          nullif(trim(source_metadata->>'utm_source'), '') as fonte,
          nullif(trim(source_metadata->>'utm_campaign'), '') as campanha,
          coalesce(nullif(source_metadata->>'ad_title', ''), nullif(source_metadata->>'utm_ad', ''),
            nullif(source_metadata->>'ad_id', '')) as anuncio,
          nullif(trim(source_metadata->>'utm_adset'), '') as conjunto
        from public.contacts
        where organization_id = $1 and created_at >= $2 and created_at < $3
          and kind = 'person' and contact_type = 'cliente' and not is_anonymized and is_merged_into is null
      ), totais as (
        select origem, count(*)::int as total from contatos group by origem
      ), pagina as (
        select * from contatos where $4 = 'todas' or origem = $4
        order by criado_em desc, id desc limit $5 offset $6
      )
      select coalesce((select jsonb_object_agg(origem, total) from totais), '{}') as totais,
        coalesce((select jsonb_agg(p order by criado_em desc, id desc) from pagina p), '[]') as leads`,
      [org.orgId, inicioDoDia(de, fuso), inicioDoDia(proximoDia(ate), fuso), origem, tamanho, (pagina - 1) * tamanho],
    );
  } catch (erro) {
    logger.error("leads_por_origem.consulta_falhou", { erro: erro instanceof Error ? erro.message : String(erro) });
  }
  const totalGeral = chaves.reduce((total, chave) => total + (dados?.totais[chave] ?? 0), 0);
  const total = origem === "todas" ? totalGeral : dados?.totais[origem] ?? 0;
  const paginas = Math.max(1, Math.ceil(total / tamanho));
  const destino = (filtro: string, numero = 1) => `${base}?${new URLSearchParams({ de, ate, origem: filtro, pagina: String(numero) })}`;
  const tag = tagDeIdioma(user.idioma);
  const data = new Intl.DateTimeFormat(tag, { dateStyle: "short", timeStyle: "short", timeZone: fuso });
  const numero = new Intl.NumberFormat(tag);

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-6 overflow-y-auto px-1 pb-6">
      <CabecalhoDaPagina
        titulo={t("Leads por origem")}
        sub={t("Veja quem chegou, de onde veio e quais entradas ficaram sem rastreio.")}
        acoes={<Link className={botaoSecundario} href="/app/analise/conversas">{t("Ver conversas e vendas")}</Link>}
      />

      <form method="get" className="flex flex-wrap items-end gap-3">
        <label className="grid gap-1.5 text-sm font-semibold">{t("De")}<input className={campoDeData} required type="date" name="de" defaultValue={de} /></label>
        <label className="grid gap-1.5 text-sm font-semibold">{t("Até")}<input className={campoDeData} required type="date" name="ate" defaultValue={ate} /></label>
        <input type="hidden" name="origem" value={origem} />
        <button className="h-10 rounded-md bg-cta px-4 text-sm font-semibold text-cta-foreground hover:opacity-90">{t("Aplicar período")}</button>
      </form>
      {!validado.success && <p role="status" className="text-sm text-muted-foreground">{t("Filtros inválidos. Exibindo o mês atual.")}</p>}
      {!dados ? <p role="alert">{t("Não foi possível carregar os leads. Tente novamente.")}</p> : (
        <>
          <nav aria-label={t("Filtrar por origem")} className="grid grid-cols-[repeat(auto-fill,minmax(min(150px,100%),150px))] gap-3">
            {todasAsChaves.map((chave) => (
              <Link key={chave} href={destino(chave)} aria-current={origem === chave ? "true" : undefined}
                className={`rounded-md border bg-surface px-5 py-5 hover:bg-surface-elevated ${origem === chave ? "border-2 border-text" : "border-border"}`}>
                <span className={`inline-block rounded-sm px-2 py-0.5 text-xs font-semibold ${chave === "todas" ? "bg-muted" : origens[chave]}`}>
                  {rotulos[chave]}
                </span>
                <strong className="mt-2 block text-[22px] leading-tight font-semibold tabular-nums">{numero.format(chave === "todas" ? totalGeral : dados.totais[chave] ?? 0)}</strong>
              </Link>
            ))}
          </nav>
          <section className="flex flex-col gap-4 rounded-md border border-border bg-surface p-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="font-display text-base leading-tight font-semibold">{t("Entradas no período")}</h2>
              <span className="text-[13px] text-text-muted">{numero.format(total)} {t("no filtro")} · {fuso}</span>
            </div>
            {dados.leads.length ? (
              <div className="overflow-x-auto rounded-md border border-border">
                <table className={`w-full min-w-[640px] text-left text-sm ${TABELA_LISTA_NO_CELULAR}`}>
                  <thead className="border-b border-border text-xs font-semibold text-text-muted"><tr>
                    <th className="px-4 py-3" scope="col">{t("Lead")}</th>
                    <th className="px-4 py-3" scope="col">{t("Origem")}</th>
                    <th className="px-4 py-3" scope="col">{t("Campanha / anúncio")}</th>
                    <th className="px-4 py-3" scope="col">{t("Entrada")}</th>
                  </tr></thead>
                  <tbody className="divide-y">
                    {dados.leads.map((lead) => <tr key={lead.id} className="align-top hover:bg-muted/30">
                      <th scope="row" className="break-words px-4 py-3 font-medium"><Link className="font-normal underline underline-offset-2" href={`/app/contacts/${lead.id}`}>{lead.nome ?? t("Contato sem nome")}</Link></th>
                      <td className="px-4 py-3">
                        <span className={`inline-block rounded-sm px-2 py-0.5 text-xs font-semibold ${origens[lead.origem]}`}>{rotulos[lead.origem]}</span>
                        {lead.fonte && <p className="mt-1 break-words text-xs text-muted-foreground">{lead.fonte}</p>}
                      </td>
                      <td className="max-w-xs break-words px-4 py-3">
                        <p>{lead.campanha ?? lead.anuncio ?? "—"}</p>
                        {lead.conjunto && <p className="text-xs text-muted-foreground">{t("Conjunto:")} {lead.conjunto}</p>}
                        {lead.campanha && lead.anuncio && <p className="text-xs text-muted-foreground">{t("Anúncio:")} {lead.anuncio}</p>}
                      </td>
                      <td className="whitespace-nowrap px-4 py-3 tabular-nums">{data.format(new Date(lead.criado_em))}</td>
                    </tr>)}
                  </tbody>
                </table>
              </div>
            ) : <p className="px-4 py-10 text-center text-sm text-muted-foreground">{pagina > paginas ? t("Esta página não tem mais resultados.") : t("Nenhum lead neste período e origem.")}</p>}
            {(paginas > 1 || pagina > 1) && <nav className="flex items-center justify-between gap-2 text-sm" aria-label={t("Páginas de leads")}>
              {pagina > 1 ? <Link className={`${botaoSecundario} h-8 px-3`} href={destino(origem, Math.min(pagina - 1, paginas))}>{t("Anterior")}</Link> : <span aria-disabled="true" className={`${botaoSecundario} h-8 px-3 text-text-muted opacity-60`}>{t("Anterior")}</span>}
              <span>{t("Página")} {numero.format(pagina)} {t("de")} {numero.format(paginas)}</span>
              {pagina < paginas ? <Link className={`${botaoSecundario} h-8 px-3`} href={destino(origem, pagina + 1)}>{t("Próxima")}</Link> : <span aria-disabled="true" className={`${botaoSecundario} h-8 px-3 text-text-muted opacity-60`}>{t("Próxima")}</span>}
            </nav>}
          </section>
          <p className="text-[13px] text-text-muted">{t("Uma linha por contato novo, mesmo sem lead aberto. Campanha, conjunto e anúncio aparecem quando foram capturados. Para investigar entradas sem rastreio,")} <Link href="/app/settings/conversoes" className="underline">{t("consulte a configuração de conversões e links rastreáveis")}</Link>.</p>
        </>
      )}
    </div>
  );
}
