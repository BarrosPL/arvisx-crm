"use client";

import { Fragment, useMemo, useState } from "react";

import type { LinhaPainelGoogle } from "@/lib/plataformas-de-anuncio/google/painel";
import { Buildings, CalendarBlank, CaretDown, CaretRight, MagnifyingGlass } from "@/lib/ui/icons";
import { useTagDeIdioma } from "@/hooks/i18n/useLocaleDeData";
import { useT } from "@/hooks/i18n/useT";

import { TABELA_LISTA_NO_CELULAR } from "@/components/area/lista-no-celular";
import {
  BarraDeProporcao,
  BarrasDeRanking,
  CartaoDeNumero,
  CartaoDoPainel,
  CelulaDoPainel,
  COR_ANTERIOR,
  FaixaDeNumeros,
  GradeDoPainel,
  useFormatosDoPainel,
} from "@/components/painel";
import { Button } from "@/components/ui/button";
import { Chip } from "@/components/ui/chip";
type Dimensao = "campanha" | "grupo" | "anuncio" | "palavraChave";
const niveis = {
  campanha: { plural: "Campanhas", singular: "Campanha", sem: "Campanha não informada" },
  grupo: { plural: "Grupos de anúncios", singular: "Grupo", sem: "Grupo não informado" },
  anuncio: { plural: "Anúncios", singular: "Anúncio", sem: "Anúncio não informado" },
  palavraChave: {
    plural: "Palavras-chave",
    singular: "Palavra-chave",
    sem: "Palavra-chave não informada",
  },
} as const;
const dimensoes: Dimensao[] = ["campanha", "grupo", "anuncio", "palavraChave"];
const ausente = "sem-conta";
const formatadores = new Map<string, Intl.NumberFormat>();
const porPagina = 10;

interface Totais {
  negocios: number;
  ganhos: number;
  perdidos: number;
  valores: Map<string, number>;
  semMoeda: boolean;
}

function somar(linhas: LinhaPainelGoogle[]): Totais {
  const totais: Totais = {
    negocios: 0,
    ganhos: 0,
    perdidos: 0,
    valores: new Map(),
    semMoeda: false,
  };
  for (const linha of linhas) {
    totais.negocios += linha.negocios;
    totais.ganhos += linha.ganhos;
    totais.perdidos += linha.perdidos;
    if (linha.ganhos && linha.moeda && /^[A-Z]{3}$/.test(linha.moeda)) {
      totais.valores.set(
        linha.moeda,
        (totais.valores.get(linha.moeda) ?? 0) + linha.valorGanhoCentavos,
      );
    } else if (linha.ganhos) {
      totais.semMoeda = true;
    }
  }
  return totais;
}

function dinheiro(totais: Totais, locale: string, t: (texto: string) => string) {
  const valores = [...totais.valores]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([moeda, centavos]) => {
      const chave = locale + "/" + moeda;
      let formato = formatadores.get(chave);
      if (!formato) {
        formato = new Intl.NumberFormat(locale, {
          style: "currency",
          currency: moeda,
          minimumFractionDigits: 0,
          maximumFractionDigits: 2,
        });
        formatadores.set(chave, formato);
      }
      return formato.format(centavos / 100);
    });
  if (totais.semMoeda) valores.push(t("Moeda não informada"));
  return valores.join(" · ") || "—";
}

function taxa(totais: Totais, porcentagem: Intl.NumberFormat) {
  return totais.negocios ? porcentagem.format(totais.ganhos / totais.negocios) : "—";
}

function identificador(linha: LinhaPainelGoogle, nivel: Dimensao) {
  if (nivel === "campanha") return linha.campanhaId;
  if (nivel === "grupo") return linha.grupoId;
  if (nivel === "anuncio") return linha.anuncioId;
  return null;
}

function tituloDoNivel(linha: LinhaPainelGoogle, nivel: Dimensao, t: (texto: string) => string) {
  const id = identificador(linha, nivel);
  return linha[nivel] || (id ? `${t(niveis[nivel].singular)} ${id}` : t(niveis[nivel].sem));
}

function origem(linha: LinhaPainelGoogle, nivel: Dimensao) {
  const partes: (string | null)[] = [linha.conta];
  for (const item of dimensoes) {
    if (nivel === "palavraChave" && item === "anuncio") continue;
    const id = identificador(linha, item);
    partes.push(id ? `id:${id}` : linha[item] ? `nome:${linha[item]}` : null);
    if (item === nivel) break;
  }
  return JSON.stringify(partes);
}

function agrupar(
  linhas: LinhaPainelGoogle[],
  nivel: Dimensao,
  locale: string,
  t: (texto: string) => string,
) {
  const grupos = new Map<string, LinhaPainelGoogle[]>();
  for (const linha of linhas) {
    const chave = origem(linha, nivel);
    const grupo = grupos.get(chave);
    if (grupo) grupo.push(linha);
    else grupos.set(chave, [linha]);
  }
  return [...grupos]
    .map(([chave, itens]) => {
      const linha = itens.find((item) => !!item[nivel]) ?? itens[0]!;
      return { chave, linha, titulo: tituloDoNivel(linha, nivel, t), totais: somar(itens) };
    })
    .sort(
      (a, b) =>
        b.totais.negocios - a.totais.negocios ||
        b.totais.ganhos - a.totais.ganhos ||
        a.titulo.localeCompare(b.titulo, locale),
    );
}

function inicioEm(hoje: string, dias: number) {
  const data = new Date(hoje + "T00:00:00Z");
  data.setUTCDate(data.getUTCDate() - dias + 1);
  return data.toISOString().slice(0, 10);
}

interface Props {
  linhas: LinhaPainelGoogle[];
  hoje: string;
  nomesDasContas?: Record<string, string>;
}

export function PainelGoogleAds({ linhas, hoje, nomesDasContas }: Props) {
  const t = useT();
  const locale = useTagDeIdioma();
  const f = useFormatosDoPainel();
  const porcentagem = new Intl.NumberFormat(locale, { style: "percent", maximumFractionDigits: 1 });
  const numero = new Intl.NumberFormat(locale);
  const dataCurta = new Intl.DateTimeFormat(locale, {
    day: "2-digit",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  });
  const [dias, setDias] = useState(30);
  const [conta, setConta] = useState("");
  const [nivel, setNivel] = useState<Dimensao>("campanha");
  const [busca, setBusca] = useState("");
  const [aberto, setAberto] = useState<string | null>(null);
  const [pagina, setPagina] = useState(1);
  const inicio = inicioEm(hoje, dias);
  const contas = useMemo(
    () => [...new Set(linhas.map((l) => l.conta ?? ausente))].sort(),
    [linhas],
  );
  const filtradas = useMemo(
    () =>
      linhas.filter(
        (l) => l.dia >= inicio && l.dia <= hoje && (!conta || (l.conta ?? ausente) === conta),
      ),
    [linhas, inicio, hoje, conta],
  );
  const total = useMemo(() => somar(filtradas), [filtradas]);
  const emAberto = total.negocios - total.ganhos - total.perdidos;
  const campanhas = useMemo(
    () => agrupar(filtradas, "campanha", locale, t),
    [filtradas, locale, t],
  );
  const grupos = useMemo(
    () => (nivel === "campanha" ? campanhas : agrupar(filtradas, nivel, locale, t)),
    [filtradas, nivel, campanhas, locale, t],
  );
  const nomeConta = (id: string | null) =>
    id && id !== ausente
      ? nomesDasContas?.[id] || id.replace(/^(\d{3})(\d{3})(\d{4})$/, "$1-$2-$3")
      : t("Conta não informada");
  const normalizar = (valor: string) =>
    valor
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .toLocaleLowerCase(locale);
  const termo = normalizar(busca.trim());
  const visiveis = grupos.filter(
    ({ titulo, linha }) =>
      !termo ||
      normalizar(
        [
          titulo,
          nomeConta(linha.conta),
          linha.conta,
          identificador(linha, nivel),
          linha.campanha,
          linha.grupo,
        ].join(" "),
      ).includes(termo),
  );
  const paginas = Math.max(1, Math.ceil(visiveis.length / porPagina));
  // Rosca virou barra de proporção + lista (protótipo dos painéis): mesmas três contagens.
  const situacoes = [
    { nome: t("Ganhos"), valor: total.ganhos, cor: "var(--color-success)" },
    { nome: t("Em aberto"), valor: emAberto, cor: "var(--color-info)" },
    { nome: t("Perdidos"), valor: total.perdidos, cor: COR_ANTERIOR },
  ];
  function voltarAoInicio() {
    setPagina(1);
    setAberto(null);
  }
  const periodo = dataCurta
    .formatRange(new Date(inicio + "T00:00:00Z"), new Date(hoje + "T00:00:00Z"))
    .replace(/[\u2009\u202F]/g, " ");

  const seletor =
    "relative flex min-h-11 items-center gap-2 rounded-sm border border-border-control bg-surface px-2.5 text-muted-foreground lg:min-h-9 [&_svg]:pointer-events-none [&_svg]:absolute [&_svg:last-child]:right-2.5";
  const caixaDoSeletor =
    "-mx-2.5 w-full min-w-0 cursor-pointer appearance-none self-stretch border-0 bg-transparent py-2 pr-7 pl-8 text-[13px] text-text";

  return (
    <section
      className="grid w-full min-w-0 gap-3 text-sm leading-[1.45] text-text tabular-nums lg:gap-4 [&_:focus-visible]:outline-2 [&_:focus-visible]:outline-offset-2 [&_:focus-visible]:outline-accent [&_button]:cursor-pointer"
      data-superficie="clara"
      aria-label={t("Resultados no CRM")}
    >
      <header>
        <h2 className="font-display text-xl leading-tight font-[650] tracking-tight">
          {t("Resultados no CRM")}
        </h2>
        <p className="mt-1 text-[13px] text-muted-foreground">
          {t("Negócios criados a partir de anúncios do Google.")}
        </p>
      </header>
      <div className="grid grid-cols-1 gap-2.5 sm:flex sm:flex-wrap sm:items-end [&_label]:grid [&_label]:min-w-0 [&_label]:gap-1 [&_label>span:first-child]:text-[11px] [&_label>span:first-child]:font-semibold [&_label>span:first-child]:text-muted-foreground">
        <label className="sm:w-[220px]">
          <span>{t("Conta de anúncios")}</span>
          <span className={seletor}>
            <Buildings size={17} aria-hidden />
            <select
              className={caixaDoSeletor}
              value={conta}
              onChange={(e) => {
                setConta(e.target.value);
                voltarAoInicio();
              }}
              aria-label={t("Conta de anúncios")}
            >
              <option value="">{t("Todas as contas")}</option>
              {contas.map((c) => (
                <option key={c} value={c}>
                  {nomeConta(c)}
                </option>
              ))}
            </select>
            <CaretDown size={12} aria-hidden />
          </span>
        </label>
        <label className="sm:w-[200px]">
          <span>{t("Período de criação")}</span>
          <span className={seletor}>
            <CalendarBlank size={17} aria-hidden />
            <select
              className={caixaDoSeletor}
              value={dias}
              onChange={(e) => {
                setDias(Number(e.target.value));
                voltarAoInicio();
              }}
              aria-label={t("Período de criação")}
            >
              {[7, 30, 90].map((n) => (
                <option key={n} value={n}>
                  {t("Últimos {n} dias").replace("{n}", String(n))}
                </option>
              ))}
            </select>
            <CaretDown size={12} aria-hidden />
          </span>
        </label>
      </div>
      <FaixaDeNumeros colunas={4}>
        <CartaoDeNumero
          destaque
          rotulo={t("Negócios atribuídos")}
          valor={numero.format(total.negocios)}
          nota={t("Criados no período")}
        />
        <CartaoDeNumero
          rotulo={t("Negócios ganhos")}
          valor={numero.format(total.ganhos)}
          nota={t("Marcados como ganhos")}
        />
        <CartaoDeNumero
          rotulo={t("Taxa de ganho")}
          valor={taxa(total, porcentagem)}
          nota={t("Ganhos ÷ atribuídos")}
        />
        <CartaoDeNumero
          rotulo={t("Valor ganho")}
          valor={dinheiro(total, locale, t)}
          nota={t("Valor dos ganhos no CRM")}
        />
      </FaixaDeNumeros>
      <GradeDoPainel>
        <CelulaDoPainel colunas={7}>
          <CartaoDoPainel
            className="h-full"
            titulo={t("Campanhas com mais negócios")}
            subtitulo={t("Até quatro campanhas, por volume de negócios atribuídos.")}
          >
            <BarrasDeRanking
              rotulo={t("Campanhas com mais negócios")}
              linhas={campanhas.slice(0, 4).map((c) => ({
                chave: c.chave,
                rotulo: c.titulo,
                sub: nomeConta(c.linha.conta),
                valor: c.totais.negocios,
                exibicao: numero.format(c.totais.negocios),
              }))}
              textoVazio={t("Nenhuma campanha com negócios neste período.")}
            />
          </CartaoDoPainel>
        </CelulaDoPainel>
        <CelulaDoPainel colunas={5}>
          <CartaoDoPainel
            className="h-full"
            titulo={t("Situação dos negócios")}
            subtitulo={t("Resultado atual dos negócios criados no período.")}
          >
            <div className="flex items-baseline gap-1.5">
              <b className="font-display text-[2rem] leading-none font-[650]">
                {numero.format(total.negocios)}
              </b>
              <span className="text-[13px] text-muted-foreground">{t("negócios")}</span>
            </div>
            <BarraDeProporcao
              alta
              semLegenda
              partes={situacoes.map((s) => ({ rotulo: s.nome, valor: s.valor, cor: s.cor }))}
            />
            <ul className="grid list-none p-0 text-[13px] [&>li]:flex [&>li]:min-h-9 [&>li]:items-center [&>li]:justify-between [&>li]:gap-3 [&>li:not(:last-child)]:border-b [&>li:not(:last-child)]:border-border">
              {situacoes.map((s) => (
                <li key={s.nome}>
                  <span className="flex items-center gap-2">
                    <i
                      className="size-[9px] shrink-0 rounded-full"
                      style={{ background: s.cor }}
                      aria-hidden
                    />
                    {s.nome}
                  </span>
                  <b className="font-semibold">
                    {numero.format(s.valor)}{" "}
                    <span className="font-medium text-muted-foreground">
                      · {total.negocios ? f.porcentagem(s.valor / total.negocios, 0) : "—"}
                    </span>
                  </b>
                </li>
              ))}
            </ul>
          </CartaoDoPainel>
        </CelulaDoPainel>
      </GradeDoPainel>
      <CartaoDoPainel
        titulo={t("Origem dos negócios")}
        subtitulo={t("Abra uma linha para conferir de onde vieram os resultados.")}
        ferramentas={
          <label className="relative flex min-h-11 min-w-0 flex-1 items-center gap-2 rounded-sm border border-border-control bg-surface px-2.5 text-muted-foreground lg:min-h-[34px] [&_input]:w-full [&_input]:min-w-0 [&_input]:border-0 [&_input]:bg-transparent [&_input]:py-1 [&_input]:text-[13px] [&_input]:text-text lg:[&_input]:w-[170px] [&_input::placeholder]:text-muted-foreground">
            <MagnifyingGlass size={16} aria-hidden />
            <input
              aria-label={t("Buscar na tabela")}
              placeholder={t("Buscar na tabela")}
              type="search"
              value={busca}
              onChange={(e) => {
                setBusca(e.target.value);
                voltarAoInicio();
              }}
            />
          </label>
        }
      >
        <div className="flex flex-wrap gap-2" role="group" aria-label={t("Agrupar resultados por")}>
          {dimensoes.map((d) => (
            <Chip
              key={d}
              ligado={d === nivel}
              className="min-h-11 lg:min-h-8"
              onClick={() => {
                setNivel(d);
                setBusca("");
                voltarAoInicio();
              }}
            >
              {t(niveis[d].plural)}
            </Chip>
          ))}
        </div>
        <div className="min-w-0 overflow-x-auto rounded-sm border border-border max-lg:border-0">
          <table
            className={`w-full border-collapse text-[13px] [&_td]:align-middle [&_td:not([colspan])]:px-4 [&_td:not([colspan])]:py-2.5 [&_td:not([colspan])]:text-right [&_th]:px-4 [&_th]:py-2.5 [&_th]:align-middle [&_th:first-child]:text-left [&_tr:not(:last-child)>*]:border-b [&_tr:not(:last-child)>*]:border-border [&_tr>*:last-child]:pr-5 ${TABELA_LISTA_NO_CELULAR} max-lg:[&_td]:text-left max-lg:[&_td]:whitespace-normal`}
          >
            <thead className="bg-surface-elevated text-muted-foreground [&_th]:text-right [&_th]:text-[11px] [&_th]:font-semibold [&_th]:whitespace-nowrap [&_th:first-child]:pl-[22px]">
              <tr>
                <th scope="col">{t(niveis[nivel].singular)}</th>
                <th scope="col">{t("Negócios")}</th>
                <th scope="col">{t("Ganhos")}</th>
                <th scope="col">{t("Taxa de ganho")}</th>
                <th scope="col">{t("Valor ganho")}</th>
              </tr>
            </thead>
            <tbody>
              {visiveis.slice((pagina - 1) * porPagina, pagina * porPagina).map((g) => {
                const expandida = aberto === g.chave;
                const contexto = [nomeConta(g.linha.conta)];
                if (nivel !== "campanha") contexto.push(tituloDoNivel(g.linha, "campanha", t));
                if (nivel === "anuncio" || nivel === "palavraChave")
                  contexto.push(tituloDoNivel(g.linha, "grupo", t));
                const id = identificador(g.linha, nivel);
                return (
                  <Fragment key={g.chave}>
                    <tr className={expandida ? "bg-accent-soft" : undefined}>
                      <th scope="row">
                        <button
                          type="button"
                          className="flex w-full items-center gap-2 border-0 bg-transparent p-0 text-left text-[13px] hover:text-accent [&_b]:block [&_b]:font-semibold [&_b]:wrap-anywhere [&_small]:mt-0.5 [&_small]:block [&_small]:text-[11px] [&_small]:font-normal [&_small]:wrap-anywhere [&_small]:text-muted-foreground [&_svg]:shrink-0 [&_svg]:text-accent"
                          aria-expanded={expandida}
                          onClick={() => setAberto(expandida ? null : g.chave)}
                        >
                          {expandida ? (
                            <CaretDown size={14} aria-hidden />
                          ) : (
                            <CaretRight size={14} aria-hidden />
                          )}
                          <span>
                            <b>{g.titulo}</b>
                            <small>
                              {contexto.join(" · ")}
                              {id && g.linha[nivel] && !g.titulo.includes(`(${id})`)
                                ? ` · ID ${id}`
                                : ""}
                            </small>
                          </span>
                        </button>
                      </th>
                      <td>{numero.format(g.totais.negocios)}</td>
                      <td>{numero.format(g.totais.ganhos)}</td>
                      <td>{taxa(g.totais, porcentagem)}</td>
                      <td>{dinheiro(g.totais, locale, t)}</td>
                    </tr>
                    {expandida && (
                      <tr>
                        <td
                          colSpan={5}
                          className="bg-accent-soft px-5 pt-3 pb-4 pl-[38px] text-left [&_dd]:font-semibold [&_dl]:flex [&_dl]:flex-wrap [&_dl]:gap-[22px] [&_dt]:text-xs [&_dt]:text-muted-foreground"
                        >
                          <dl>
                            <div>
                              <dt>{t("Conta Google Ads")}</dt>
                              <dd>
                                {nomeConta(g.linha.conta)}
                                {g.linha.conta && nomesDasContas?.[g.linha.conta]
                                  ? ` · ${g.linha.conta}`
                                  : ""}
                              </dd>
                            </div>
                            <div>
                              <dt>
                                {nivel === "palavraChave"
                                  ? t("Palavra-chave recebida no link")
                                  : t("Identificador no link")}
                              </dt>
                              <dd>
                                {nivel === "palavraChave"
                                  ? g.linha.palavraChave || t("Não informado")
                                  : (id ?? t("Não informado"))}
                              </dd>
                            </div>
                            <div>
                              <dt>{t("Situação no CRM")}</dt>
                              <dd>
                                {numero.format(g.totais.ganhos)} {t("ganhos")} ·{" "}
                                {numero.format(
                                  g.totais.negocios - g.totais.ganhos - g.totais.perdidos,
                                )}{" "}
                                {t("em aberto")} · {numero.format(g.totais.perdidos)}{" "}
                                {t("perdidos")}
                              </dd>
                            </div>
                          </dl>
                        </td>
                      </tr>
                    )}
                  </Fragment>
                );
              })}
              {!visiveis.length && (
                <tr>
                  <td colSpan={5} className="px-3.5 py-6 text-center text-muted-foreground">
                    {busca
                      ? t("Nenhum resultado para esta busca.")
                      : t("Nenhum negócio atribuído ao Google Ads nesta conta e período.")}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
          <span>
            {periodo} · {visiveis.length} {visiveis.length === 1 ? t("resultado") : t("resultados")}
          </span>
          <div className="flex items-center gap-1.5">
            <Button
              type="button"
              variant="secondary"
              size="sm"
              disabled={pagina === 1}
              onClick={() => {
                setPagina(pagina - 1);
                setAberto(null);
              }}
            >
              {t("Anterior")}
            </Button>
            <span>
              {t("{atual} de {total}")
                .replace("{atual}", numero.format(pagina))
                .replace("{total}", numero.format(paginas))}
            </span>
            <Button
              type="button"
              variant="secondary"
              size="sm"
              disabled={pagina >= paginas}
              onClick={() => {
                setPagina(pagina + 1);
                setAberto(null);
              }}
            >
              {t("Próxima")}
            </Button>
          </div>
        </div>
      </CartaoDoPainel>
    </section>
  );
}
