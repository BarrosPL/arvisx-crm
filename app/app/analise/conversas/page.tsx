import { redirect } from "next/navigation";
import Link from "next/link";
import { z } from "zod";
import { traduzir } from "@/lib/i18n/dicionario";
import { tagDeIdioma } from "@/lib/i18n/datas";
import { requireAuth, resolveActiveOrg } from "@/lib/auth/server";
import { ROLE_RANK } from "@/lib/auth/types";
import { consultarConversasAnteriores, consultarConversasEVendas, origens, type LinhaDoPainel } from "@/lib/relatorios/conversas-e-vendas";
import { periodoDoAtalho } from "@/lib/relatorios/atalhos-de-periodo";
import { fusoDoRelatorio, janelaDoRelatorio, periodoPassaDoTeto, proximoDia } from "@/lib/relatorios/janela";
import { logger } from "@/lib/logger";
import { formatCents, MOEDA_PADRAO } from "@/lib/money";
import { CabecalhoDaPagina } from "@/components/ui/cabecalho-da-pagina";
import { DownloadSimple } from "@/lib/ui/icons";

export const metadata = { title: "Conversas e vendas" };
export const dynamic = "force-dynamic";

const fontes = {
  meta: "#2563eb",
  google: "#0f9f78",
  outras: "#8b5cf6",
  sem_origem: "#e28a19",
};
type Rotulos = Record<(typeof origens)[number], string>;
const filtros = z.object({
  de: z.iso.date(),
  ate: z.iso.date(),
  origem: z.enum(["todas", ...origens]).default("todas"),
}).refine(({ de, ate }) => de >= "1900-01-01" && ate <= "9998-12-31" && de <= ate && !periodoPassaDoTeto(de, ate));
const diaMs = 86_400_000;
// `x-cv` do protótipo (`#/analise/conversas`): cartões `card--pad` com título
// `card__title`, campos de 40px e botões secundários de 40px.
const painel = "flex min-w-0 flex-col gap-4 rounded-md border border-border bg-surface p-5 text-text";
const tituloDoPainel = "font-display text-base leading-tight font-semibold";
const campo = "h-10 w-full min-w-[150px] rounded-md border border-border-control bg-surface px-3 text-sm text-text";
const botaoSecundario =
  "inline-flex h-10 items-center justify-center gap-2 rounded-md border border-border bg-surface px-4 text-sm font-semibold text-text hover:bg-surface-elevated";
const somar = (linhas: LinhaDoPainel[], chave: Exclude<keyof LinhaDoPainel, "dia" | "origem">) =>
  linhas.reduce((total, linha) => total + linha[chave], 0);

function Barras({ dias, linhas, vendas, rotulos, t }: { dias: string[]; linhas: LinhaDoPainel[]; vendas?: boolean; rotulos: Rotulos; t: (texto: string) => string }) {
  const porDia = new Map<string, LinhaDoPainel[]>();
  for (const linha of linhas) {
    const grupo = porDia.get(linha.dia) ?? [];
    grupo.push(linha);
    porDia.set(linha.dia, grupo);
  }
  const chave = vendas ? "vendas" : "conversas";
  const maximo = Math.max(1, ...Array.from(porDia.values(), (grupo) => somar(grupo, chave)));
  if (!somar(linhas, chave)) return <p className="grid h-36 place-items-center rounded-md bg-surface-elevated px-4 text-center text-[13px] text-text-muted">{vendas ? t("Sem vendas neste recorte.") : t("Sem conversas neste recorte.")}</p>;

  return (
    <div className="overflow-x-auto pb-1" tabIndex={0} aria-label={vendas ? t("Vendas por dia") : t("Conversas por origem e dia")}>
      <div className="flex items-end gap-1" style={{ minWidth: Math.max(0, dias.length * 28) }}>
        {dias.map((dia) => {
          const grupo = porDia.get(dia) ?? [];
          const total = somar(grupo, chave);
          const detalhe = grupo.filter((linha) => linha.conversas).map((linha) => `${rotulos[linha.origem]}: ${linha.conversas}`).join(", ");
          return (
            <div key={dia} className="grid min-w-[28px] flex-1 justify-items-center gap-1" title={`${dia}: ${total}${!vendas && detalhe ? ` (${detalhe})` : ""}`}>
              <div className="flex h-[120px] w-full flex-col justify-end overflow-hidden rounded-t" aria-hidden="true">
                {vendas ? <div style={{ height: `${100 * total / maximo}%`, backgroundColor: fontes.meta }} /> :
                  grupo.map((linha) => <div key={linha.origem} style={{ height: `${100 * linha.conversas / maximo}%`, backgroundColor: fontes[linha.origem] }} />)}
              </div>
              <div className="text-[10px] text-text-muted">{dia.slice(8)}/{dia.slice(5, 7)}</div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

export default async function ConversasEVendasPage({ searchParams }: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const user = await requireAuth();
  const t = (texto: string) => traduzir(texto, user.idioma);
  const tag = tagDeIdioma(user.idioma);
  const numero = new Intl.NumberFormat(tag);
  const percentual = new Intl.NumberFormat(tag, { style: "percent", maximumFractionDigits: 1 });
  const taxa = (parte: number, total: number) => total ? percentual.format(parte / total) : "—";
  const rotulos: Rotulos = {
    meta: "Meta Ads",
    google: "Google Ads",
    outras: t("Outras origens"),
    sem_origem: t("Não rastreada"),
  };
  const org = await resolveActiveOrg(user);
  if (!org) redirect("/app");
  if (ROLE_RANK[org.role] < ROLE_RANK.manager) redirect("/403");
  const fuso = fusoDoRelatorio(org.timezone);
  const padrao = periodoDoAtalho("mes", new Date(), fuso);
  const parametros = await searchParams;
  const resultado = filtros.safeParse({ ...padrao, ...parametros });
  const { de, ate, origem } = resultado.success ? resultado.data : { ...padrao, origem: "todas" as const };
  const inicio = Date.parse(de);
  const diasNoPeriodo = (Date.parse(ate) - inicio) / diaMs + 1;
  const dataIso = (instante: number) => new Date(instante).toISOString().slice(0, 10);
  const deAnterior = dataIso(inicio - diasNoPeriodo * diaMs);
  const ateAnterior = dataIso(inicio - diaMs);
  const moeda = org.currency?.trim().toUpperCase() || MOEDA_PADRAO;
  const [atual, anterior] = await Promise.allSettled([
    consultarConversasEVendas(org.orgId, janelaDoRelatorio(de, ate, fuso), origem, moeda),
    consultarConversasAnteriores(org.orgId, janelaDoRelatorio(deAnterior, ateAnterior, fuso)),
  ]);
  const resposta = atual.status === "fulfilled" ? atual.value : null;
  if (atual.status === "rejected") {
    const erro = atual.reason;
    logger.error("painel_conversas_e_vendas.consulta_falhou", { erro: erro instanceof Error ? erro.message : String(erro) });
  }
  const conversasAnteriores = anterior.status === "fulfilled"
    ? anterior.value.reduce((total, linha) =>
      origem === "todas" || linha.origem === origem ? total + linha.conversas : total, 0)
    : null;
  if (anterior.status === "rejected") {
    const erro = anterior.reason;
    logger.warn("painel_conversas_e_vendas.comparacao_falhou", { erro: erro instanceof Error ? erro.message : String(erro) });
  }

  const dias = [];
  for (let dia = de; dia <= ate; dia = proximoDia(dia)) dias.push(dia);
  const dados = resposta?.linhas ?? [];
  const conversas = somar(dados, "conversas");
  const contatos = somar(dados, "contatos");
  const rastreadas = somar(dados.filter((linha) => linha.origem !== "sem_origem"), "conversas");
  const vendas = somar(dados, "vendas");
  const convertidos = somar(dados, "convertidos");
  const csv = [
    t("Data;Origem;Conversas;Contatos;Contatos com lead;Contatos com lead ganho;Vendas;Valor vendido (centavos);Moeda"),
    ...dados.map((l) => [l.dia, rotulos[l.origem], l.conversas, l.contatos, l.em_negociacao, l.convertidos, l.vendas, l.valor_centavos, moeda].join(";")),
  ].join("\r\n");
  const etapas = [
    { nome: t("Contatos com conversa nova"), total: contatos },
    { nome: t("Contatos com lead"), total: somar(dados, "em_negociacao") },
    { nome: t("Contatos com lead ganho"), total: convertidos },
  ];

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-5 overflow-y-auto px-1 pb-6">
      <CabecalhoDaPagina
        titulo={t("Conversas e vendas")}
        sub={t("Acompanhe da origem da conversa até o lead ganho.")}
        acoes={
          <>
            <Link className={botaoSecundario} href="/app/radar">{t("Ver leads em risco")}</Link>
            <Link className={botaoSecundario} href="/app/analise/leads">{t("Ver leads por origem")}</Link>
          </>
        }
      />
      <form className="flex flex-wrap items-end gap-3" method="get">
        <label className="grid flex-[0_1_180px] gap-1.5 text-sm font-semibold">{t("De")}<input className={campo} required type="date" name="de" defaultValue={de} /></label>
        <label className="grid flex-[0_1_180px] gap-1.5 text-sm font-semibold">{t("Até")}<input className={campo} required type="date" name="ate" defaultValue={ate} /></label>
        <label className="grid flex-[0_1_180px] gap-1.5 text-sm font-semibold">{t("Origem")}<select className={`${campo} font-normal`} name="origem" defaultValue={origem}>
          <option value="todas">{t("Todas as origens")}</option>
          {origens.map((chave) => <option value={chave} key={chave}>{rotulos[chave]}</option>)}
        </select></label>
        <button className="mb-px h-10 rounded-md border border-cta bg-cta px-4 text-sm font-semibold text-cta-foreground hover:bg-cta-hover">{t("Aplicar")}</button>
        {resposta && <a className={botaoSecundario} href={`data:text/csv;charset=utf-8,${encodeURIComponent("\uFEFF" + csv)}`} download={`conversas-e-vendas-${de}-${ate}.csv`}><DownloadSimple size={16} aria-hidden />{t("Baixar CSV")}</a>}
      </form>
      {!resultado.success && <p role="status" className="text-sm text-muted-foreground">{t("Período inválido. Exibindo o mês atual.")}</p>}
      {!resposta ? <p role="alert">{t("Não foi possível carregar os dados. Tente aplicar os filtros novamente.")}</p> : (
        <div className="grid gap-4 lg:grid-cols-2">
          <section className={painel}>
            <h2 className={tituloDoPainel}>{t("Visão geral das conversas")}</h2>
            <p className="font-display text-[22px] leading-tight font-semibold tabular-nums">{numero.format(conversas)}</p>
            <p className="text-[13px] text-text-muted">{t("Conversas novas")}</p>
            {conversasAnteriores !== null && conversasAnteriores > 0 && <p className="text-[13px] text-text-muted">{percentual.format(conversas / conversasAnteriores - 1)} {t("em relação ao período anterior")}</p>}
            {conversasAnteriores === null && <p className="text-[13px] text-text-muted">{t("Comparação com o período anterior indisponível.")}</p>}
            <div className="h-2 overflow-hidden rounded-full bg-surface-elevated" aria-hidden="true">
              <div className="h-full bg-cta" style={{ width: conversas ? `${rastreadas / conversas * 100}%` : 0 }} />
            </div>
            <dl className="grid grid-cols-[repeat(auto-fill,minmax(min(200px,100%),1fr))] gap-x-5 gap-y-2.5 text-sm">
              <div><dt className="text-xs font-semibold text-text-muted">{t("Rastreadas")}</dt><dd className="mt-0.5">{numero.format(rastreadas)} · {taxa(rastreadas, conversas)}</dd></div>
              <div><dt className="text-xs font-semibold text-text-muted">{t("Não rastreadas")}</dt><dd className="mt-0.5">{numero.format(conversas - rastreadas)} · {taxa(conversas - rastreadas, conversas)}</dd></div>
            </dl>
          </section>
          <section className={painel}>
            <h2 className={tituloDoPainel}>{t("Origem das conversas")}</h2>
            <dl className="grid grid-cols-[repeat(auto-fill,minmax(110px,1fr))] gap-3">
              {origens.map((chave) => <div key={chave}><dt className="text-[13px] text-text-muted"><span className="mr-1.5 inline-block size-2 rounded-full align-middle" style={{ background: fontes[chave] }} />{rotulos[chave]}</dt><dd className="text-sm font-semibold tabular-nums">{numero.format(somar(dados.filter((linha) => linha.origem === chave), "conversas"))}</dd></div>)}
            </dl>
            <Barras dias={dias} linhas={dados} rotulos={rotulos} t={t} />
          </section>
          <section className={painel}>
            <h2 className={tituloDoPainel}>{t("Funil da jornada de compra")}</h2>
            <ol className="grid gap-4">
              {etapas.map(({ nome, total }) => <li key={nome}>
                <div className="flex justify-between gap-2 text-[13px]"><span>{nome}</span><span className="tabular-nums">{numero.format(total)} · {taxa(total, contatos)}</span></div>
                <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-surface-elevated"><div className="h-full bg-cta" style={{ width: contatos ? `${total / contatos * 100}%` : 0 }} /></div>
              </li>)}
            </ol>
          </section>
          <section className={painel}>
            <h2 className={tituloDoPainel}>{t("Vendas")}</h2>
            <dl className="grid grid-cols-[repeat(auto-fill,minmax(130px,1fr))] gap-3">
              <div><dt className="text-[13px] text-text-muted">{t("Total de vendas")}</dt><dd className="text-sm font-semibold tabular-nums">{numero.format(vendas)}</dd></div>
              <div><dt className="text-[13px] text-text-muted">{t("Conversão de contatos")}</dt><dd className="text-sm font-semibold tabular-nums">{taxa(convertidos, contatos)}</dd></div>
              <div><dt className="text-[13px] text-text-muted">{t("Valor vendido")} ({moeda})</dt><dd className="text-sm font-semibold tabular-nums">{formatCents(somar(dados, "valor_centavos"), moeda)}</dd></div>
            </dl>
            {resposta.semValor > 0 && <p className="text-[13px] text-text-muted">{numero.format(resposta.semValor)} {t("venda(s) sem valor preenchido: contam em Vendas, mas não no valor.")}</p>}
            {resposta.outraMoeda > 0 && <p className="text-[13px] text-text-muted">{numero.format(resposta.outraMoeda)} {t("venda(s) em outra moeda: contam em Vendas, mas não no valor.")}</p>}
            <Barras dias={dias} linhas={dados} rotulos={rotulos} t={t} vendas />
          </section>
        </div>
      )}
      <p className="text-[13px] text-text-muted">{t("Fuso:")} {fuso}. {t("O funil conta contatos com conversa nova até o lead ganho. O cartão soma as vendas registradas desses contatos e os ganhos sem venda registrada. Não representa receita recebida.")}</p>
    </div>
  );
}
