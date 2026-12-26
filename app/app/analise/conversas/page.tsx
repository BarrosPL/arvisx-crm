import { redirect } from "next/navigation";
import Link from "next/link";
import { z } from "zod";
import { traduzir } from "@/lib/i18n/dicionario";
import { tagDeIdioma } from "@/lib/i18n/datas";
import { requireAuth, resolveActiveOrg } from "@/lib/auth/server";
import { ROLE_RANK } from "@/lib/auth/types";
import { consultarConversasAnteriores, consultarConversasEVendas, consultarFunilDasConversas, origens, type LinhaDoPainel } from "@/lib/relatorios/conversas-e-vendas";
import { periodoDoAtalho } from "@/lib/relatorios/atalhos-de-periodo";
import { fusoDoRelatorio, janelaDoRelatorio, periodoPassaDoTeto, proximoDia } from "@/lib/relatorios/janela";
import { logger } from "@/lib/logger";
import { formatCents, MOEDA_PADRAO } from "@/lib/money";
import { CabecalhoDaPagina } from "@/components/ui/cabecalho-da-pagina";
import { DownloadSimple } from "@/lib/ui/icons";
import {
  BarraDeProporcao,
  BarrasDeRanking,
  BarrasPorDia,
  CartaoDeNumero,
  CartaoDoPainel,
  CelulaDoPainel,
  COR_ANTERIOR,
  corDaSerie,
  FaixaDeNumeros,
  GradeDoPainel,
  Legenda,
} from "@/components/painel";

export const metadata = { title: "Conversas e vendas" };
export const dynamic = "force-dynamic";

// Cor de cada origem (segue a entidade, mesmo com o filtro de origem): Meta na
// série 2 (azul), Google na série 1 (verde), Outras na série 4 e Não rastreada
// na cor recessiva, como no protótipo `dashboards/conversas.html`.
const fontes: Record<(typeof origens)[number], string> = {
  meta: corDaSerie(1),
  google: corDaSerie(0),
  outras: corDaSerie(3),
  sem_origem: COR_ANTERIOR,
};
type Rotulos = Record<(typeof origens)[number], string>;
const filtros = z.object({
  de: z.iso.date(),
  ate: z.iso.date(),
  origem: z.enum(["todas", ...origens]).default("todas"),
  funil: z.string().catch(""),
}).refine(({ de, ate }) => de >= "1900-01-01" && ate <= "9998-12-31" && de <= ate && !periodoPassaDoTeto(de, ate));
const diaMs = 86_400_000;
// Painel do protótipo `dashboards/conversas.html`: filtros num `.dcard`
// (`.filters`, 2 colunas no celular), faixa de 4 números, origem em largura
// total e funil ao lado de Vendas.
const campo = "h-10 w-full min-w-0 rounded-md border border-border-control bg-surface px-3 text-sm text-text max-lg:h-11";
const rotuloDoCampo = "grid min-w-0 gap-1 text-xs font-semibold text-text-muted";
const botaoSecundario =
  "inline-flex h-10 items-center justify-center gap-2 rounded-md border border-border bg-surface px-4 text-sm font-semibold text-text hover:bg-surface-elevated max-lg:h-11";
const somar = (linhas: LinhaDoPainel[], chave: Exclude<keyof LinhaDoPainel, "dia" | "origem">) =>
  linhas.reduce((total, linha) => total + linha[chave], 0);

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
  const { de, ate, origem, funil: funilPedido } = resultado.success ? resultado.data : { ...padrao, origem: "todas" as const, funil: "" };
  const inicio = Date.parse(de);
  const diasNoPeriodo = (Date.parse(ate) - inicio) / diaMs + 1;
  const dataIso = (instante: number) => new Date(instante).toISOString().slice(0, 10);
  const deAnterior = dataIso(inicio - diasNoPeriodo * diaMs);
  const ateAnterior = dataIso(inicio - diaMs);
  const moeda = org.currency?.trim().toUpperCase() || MOEDA_PADRAO;
  const [atual, anterior, funilDoPeriodo] = await Promise.allSettled([
    consultarConversasEVendas(org.orgId, janelaDoRelatorio(de, ate, fuso), origem, moeda),
    consultarConversasAnteriores(org.orgId, janelaDoRelatorio(deAnterior, ateAnterior, fuso)),
    consultarFunilDasConversas(org.orgId, janelaDoRelatorio(de, ate, fuso), origem, funilPedido),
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

  const funil = funilDoPeriodo.status === "fulfilled" ? funilDoPeriodo.value : null;
  if (funilDoPeriodo.status === "rejected") {
    const erro = funilDoPeriodo.reason;
    logger.warn("painel_conversas_e_vendas.funil_falhou", { erro: erro instanceof Error ? erro.message : String(erro) });
  }
  const etapas = funil?.etapas ?? [];
  const negociosNoFunil = etapas.reduce((total, etapa) => total + etapa.total, 0);
  const nomeDoFunil = funil?.funis.find(({ id }) => id === funil.selecionado)?.nome;

  const dias: string[] = [];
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
  // Sinal explícito ("+12,4%"), como no protótipo; a seta do cartão diz o sentido.
  const variacaoPercentual = new Intl.NumberFormat(tag, { style: "percent", maximumFractionDigits: 1, signDisplay: "exceptZero" });
  const variacao = conversasAnteriores !== null && conversasAnteriores > 0
    ? {
      texto: `${variacaoPercentual.format(conversas / conversasAnteriores - 1)} ${t("em relação ao período anterior")}`,
      sentido: conversas >= conversasAnteriores ? "alta" as const : "baixa" as const,
    }
    : undefined;
  const diaCurto = (dia: string) => `${dia.slice(8)}/${dia.slice(5, 7)}`;
  const diaLongo = (dia: string) => `${dia.slice(8)}/${dia.slice(5, 7)}/${dia.slice(0, 4)}`;
  const rotulosDosDias = dias.map(diaCurto);
  const rotulosLongosDosDias = dias.map(diaLongo);
  const porDia = (linhas: LinhaDoPainel[], chave: "conversas" | "vendas") => {
    const mapa = new Map<string, number>();
    for (const linha of linhas) mapa.set(linha.dia, (mapa.get(linha.dia) ?? 0) + linha[chave]);
    return dias.map((dia) => mapa.get(dia) ?? 0);
  };
  const conversasPorOrigem = origens.map((chave) => ({
    chave,
    total: somar(dados.filter((linha) => linha.origem === chave), "conversas"),
    valores: porDia(dados.filter((linha) => linha.origem === chave), "conversas"),
  }));
  const valorVendido = formatCents(somar(dados, "valor_centavos"), moeda);
  const conversao = taxa(convertidos, contatos);

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto px-1 pb-6">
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
      <CartaoDoPainel className="p-3 lg:px-3.5 lg:py-3">
        <form className="grid grid-cols-2 items-end gap-2 lg:flex lg:flex-wrap" method="get">
          <label className={`${rotuloDoCampo} lg:w-[180px]`}>{t("De")}<input className={campo} required type="date" name="de" defaultValue={de} /></label>
          <label className={`${rotuloDoCampo} lg:w-[180px]`}>{t("Até")}<input className={campo} required type="date" name="ate" defaultValue={ate} /></label>
          <label className={`${rotuloDoCampo} col-span-2 lg:w-[180px]`}>{t("Origem")}<select className={`${campo} font-normal`} name="origem" defaultValue={origem}>
            <option value="todas">{t("Todas as origens")}</option>
            {origens.map((chave) => <option value={chave} key={chave}>{rotulos[chave]}</option>)}
          </select></label>
          {funil && funil.funis.length > 1 && <label className={`${rotuloDoCampo} col-span-2 lg:w-[180px]`}>{t("Funil")}<select className={`${campo} font-normal`} name="funil" defaultValue={funil.selecionado ?? ""}>
            {funil.funis.map(({ id, nome }) => <option value={id} key={id}>{nome}</option>)}
          </select></label>}
          <div className="col-span-2 flex flex-wrap items-center gap-2 lg:ml-auto max-lg:[&>*]:flex-1">
            <button className="h-10 rounded-md border border-cta bg-cta px-4 text-sm font-semibold text-cta-foreground hover:bg-cta-hover max-lg:h-11">{t("Aplicar")}</button>
            {resposta && <a className={botaoSecundario} href={`data:text/csv;charset=utf-8,${encodeURIComponent("﻿" + csv)}`} download={`conversas-e-vendas-${de}-${ate}.csv`}><DownloadSimple size={16} aria-hidden />{t("Baixar CSV")}</a>}
          </div>
        </form>
      </CartaoDoPainel>
      {!resultado.success && <p role="status" className="text-sm text-muted-foreground">{t("Período inválido. Exibindo o mês atual.")}</p>}
      {!resposta ? <p role="alert">{t("Não foi possível carregar os dados. Tente aplicar os filtros novamente.")}</p> : (
        <>
          <FaixaDeNumeros colunas={4} rotulo={t("Números do período")}>
            <CartaoDeNumero
              testId="kpi-conversas-novas"
              destaque
              rotulo={t("Conversas novas")}
              valor={numero.format(conversas)}
              variacao={variacao}
              nota={conversasAnteriores === null ? t("Comparação com o período anterior indisponível.") : undefined}
            />
            <CartaoDeNumero
              testId="kpi-rastreadas"
              rotulo={t("Rastreadas")}
              valor={numero.format(rastreadas)}
              nota={`${taxa(rastreadas, conversas)} · ${t("Não rastreadas")}: ${numero.format(conversas - rastreadas)} · ${taxa(conversas - rastreadas, conversas)}`}
              extra={
                <div className="mt-1.5">
                  <BarraDeProporcao
                    semLegenda
                    partes={[
                      { rotulo: t("Rastreadas"), valor: rastreadas, cor: corDaSerie(0) },
                      { rotulo: t("Não rastreadas"), valor: conversas - rastreadas, cor: COR_ANTERIOR },
                    ]}
                  />
                </div>
              }
            />
            <CartaoDeNumero
              testId="kpi-total-de-vendas"
              rotulo={t("Total de vendas")}
              valor={numero.format(vendas)}
              nota={`${t("Conversão de contatos")}: ${conversao}`}
            />
            <CartaoDeNumero testId="kpi-valor-vendido" rotulo={`${t("Valor vendido")} (${moeda})`} valor={valorVendido} />
          </FaixaDeNumeros>
          <CartaoDoPainel titulo={t("Origem das conversas")} subtitulo={t("Conversas por dia, empilhadas por origem.")}>
            <Legenda itens={conversasPorOrigem.map(({ chave, total }) => ({ rotulo: rotulos[chave], cor: fontes[chave], valor: numero.format(total) }))} />
            {/* A legenda com o total de cada origem fica acima; a do gráfico (sem total) some para não repetir. */}
            <BarrasPorDia
              semLegenda
              empilhadas
              titulo={t("Conversas por origem e dia")}
              rotulos={rotulosDosDias}
              rotulosLongos={rotulosLongosDosDias}
              rotuloDoEixo={t("Dia")}
              series={conversasPorOrigem.map(({ chave, valores }) => ({ nome: rotulos[chave], valores, cor: fontes[chave] }))}
              textoVazio={t("Sem conversas neste recorte.")}
              classeDaAltura="h-[200px] lg:h-[240px]"
              testId="grafico-origem-das-conversas"
            />
          </CartaoDoPainel>
          <GradeDoPainel>
            <CelulaDoPainel colunas={6}>
              <CartaoDoPainel
                titulo={t("Funil da jornada de compra")}
                subtitulo={nomeDoFunil ? `${nomeDoFunil} · ${numero.format(negociosNoFunil)} ${t("lead(s)")}` : undefined}
                className="h-full"
              >
                {/* As etapas do funil da organização (o escolhido no filtro): onde estão
                    hoje os leads dos contatos com conversa nova no período. */}
                <BarrasDeRanking
                  variante="funil"
                  rotulo={t("Funil da jornada de compra")}
                  maximo={negociosNoFunil || 1}
                  linhas={etapas.map(({ id, nome, total }) => ({ chave: id, rotulo: nome, valor: total, exibicao: numero.format(total), depois: taxa(total, negociosNoFunil) }))}
                  textoVazio={funil ? t("Nenhuma etapa configurada em Funis.") : t("Não foi possível carregar o funil. Tente aplicar os filtros novamente.")}
                />
              </CartaoDoPainel>
            </CelulaDoPainel>
            <CelulaDoPainel colunas={6}>
              <CartaoDoPainel titulo={t("Vendas")} className="h-full">
                <dl className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                  <div className="grid gap-0.5"><dt className="order-2 text-xs text-text-subtle">{t("Total de vendas")}</dt><dd className="order-1 font-display text-xl leading-[1.1] font-[650] tabular-nums">{numero.format(vendas)}</dd></div>
                  <div className="grid gap-0.5"><dt className="order-2 text-xs text-text-subtle">{t("Conversão de contatos")}</dt><dd className="order-1 font-display text-xl leading-[1.1] font-[650] tabular-nums">{conversao}</dd></div>
                  <div className="grid gap-0.5"><dt className="order-2 text-xs text-text-subtle">{t("Valor vendido")} ({moeda})</dt><dd className="order-1 font-display text-xl leading-[1.1] font-[650] tabular-nums">{valorVendido}</dd></div>
                </dl>
                <BarrasPorDia
                  titulo={t("Vendas por dia")}
                  rotulos={rotulosDosDias}
                  rotulosLongos={rotulosLongosDosDias}
                  rotuloDoEixo={t("Dia")}
                  series={[{ nome: t("Vendas"), valores: porDia(dados, "vendas"), cor: corDaSerie(0) }]}
                  textoVazio={t("Sem vendas neste recorte.")}
                  classeDaAltura="h-[150px]"
                  testId="grafico-vendas-por-dia"
                />
                {resposta.semValor > 0 && <p className="text-xs leading-[1.5] text-text-subtle">{numero.format(resposta.semValor)} {t("venda(s) sem valor preenchido: contam em Vendas, mas não no valor.")}</p>}
                {resposta.outraMoeda > 0 && <p className="text-xs leading-[1.5] text-text-subtle">{numero.format(resposta.outraMoeda)} {t("venda(s) em outra moeda: contam em Vendas, mas não no valor.")}</p>}
              </CartaoDoPainel>
            </CelulaDoPainel>
          </GradeDoPainel>
        </>
      )}
      <p className="text-xs leading-[1.5] text-text-subtle">{t("Fuso:")} {fuso}. {t("O funil mostra em que etapa estão hoje os leads dos contatos com conversa nova no período. O cartão de vendas soma as vendas registradas desses contatos e os ganhos sem venda registrada. Não representa receita recebida.")}</p>
    </div>
  );
}
