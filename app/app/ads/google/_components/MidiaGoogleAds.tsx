"use client";

import { useEffect, useState } from "react";
import type { CampanhaGoogle } from "@/lib/plataformas-de-anuncio/google/api-google-ads";
import type { LinhaPainelGoogle } from "@/lib/plataformas-de-anuncio/google/painel";
import { useTagDeIdioma } from "@/hooks/i18n/useLocaleDeData";
import { useT } from "@/hooks/i18n/useT";
import type { ContaDeRelatorio } from "@/lib/plataformas-de-anuncio/google/contas-de-relatorio";
import { ConexoesDeRelatorio, type RemoverConta } from "./ConexoesDeRelatorio";

import { TABELA_LISTA_NO_CELULAR } from "@/components/area/lista-no-celular";
import {
  BarrasDeRanking,
  CartaoDeNumero,
  CartaoDoPainel,
  CelulaDoPainel,
  corDaSerie,
  FaixaDeNumeros,
  GradeDoPainel,
} from "@/components/painel";
import { Button } from "@/components/ui/button";
import { ArrowClockwise } from "@/lib/ui/icons";
export type ResumoMidiaGoogle =
  | { ok: true; contaId: string; campanhas: CampanhaGoogle[] }
  | { ok: false; detalhe: string; abrirConfiguracoes?: boolean };

type Periodo = { de: string; ate: string };
type Props = {
  hoje: string;
  carregar: (periodo: Periodo, customerId?: string) => Promise<ResumoMidiaGoogle>;
  contas: ContaDeRelatorio[];
  podeGerenciar: boolean;
  remover: RemoverConta;
  contaInicial?: string;
  atribuicao?: { linhas: LinhaPainelGoogle[]; fuso: string };
};

/** Barras do painel: até 10 campanhas; a tabela logo abaixo segue com todas. */
const BARRAS_NO_PAINEL = 10;
const campoDoFiltro =
  "min-h-11 w-full min-w-0 cursor-pointer rounded-sm border border-border-control bg-surface px-3 py-1 text-[13px] text-text lg:min-h-9";

const statusCampanha: Record<string, string> = { ENABLED: "Ativa", PAUSED: "Pausada" };

function moedaFormatada(locale: string, valor: number, moeda?: string) {
  return moeda
    ? new Intl.NumberFormat(locale, { style: "currency", currency: moeda }).format(valor)
    : "—";
}

function ganhosDasCampanhas(
  atribuicao: Props["atribuicao"],
  contaId: string | undefined,
  fuso: string | undefined,
  de: string,
  ate: string,
) {
  const ganhos = new Map<string, number>();
  if (!atribuicao || !contaId || !fuso || fuso !== atribuicao.fuso) return ganhos;
  for (const linha of atribuicao.linhas) {
    if (linha.conta === contaId && linha.campanhaId && linha.dia >= de && linha.dia <= ate) {
      ganhos.set(linha.campanhaId, (ganhos.get(linha.campanhaId) ?? 0) + linha.ganhos);
    }
  }
  return ganhos;
}

export function MidiaGoogleAds({ hoje, carregar, atribuicao, contas, podeGerenciar, remover, contaInicial }: Props) {
  const t = useT();
  const locale = useTagDeIdioma();
  const numero = new Intl.NumberFormat(locale, { maximumFractionDigits: 2 });
  const data = new Intl.DateTimeFormat(locale, {
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    timeZone: "UTC",
  });
  const [dias, setDias] = useState(30);
  const [escolha, setEscolha] = useState(contaInicial);
  const conta = contas.find((item) => item.customerId === escolha) ?? contas[0];
  const customerId = conta?.customerId;
  const [revisao, setRevisao] = useState(0);
  const [retorno, setRetorno] = useState<{ chave: string; dados: ResumoMidiaGoogle } | null>(null);
  const inicio = new Date(hoje + "T12:00:00Z");
  inicio.setUTCDate(inicio.getUTCDate() - dias + 1);
  const de = inicio.toISOString().slice(0, 10);
  const chave = [customerId, conta?.propria, de, hoje, revisao].join("/");
  const resultado = retorno?.chave === chave ? retorno.dados : undefined;

  useEffect(() => {
    if (!customerId) return;
    let vigente = true;
    async function ler() {
      let dados: ResumoMidiaGoogle;
      try {
        dados = await carregar({ de, ate: hoje }, customerId);
        if (dados.ok && dados.contaId !== customerId) {
          dados = { ok: false, detalhe: "O Google retornou dados de outra conta. Atualize o relatório." };
        }
      } catch {
        dados = {
          ok: false,
          detalhe: "A consulta ao Google Ads falhou. Tente atualizar em instantes.",
        };
      }
      if (vigente) setRetorno({ chave, dados });
    }
    void ler();
    return () => {
      vigente = false;
    };
  }, [carregar, customerId, de, hoje, chave]);

  const campanhas = resultado?.ok ? resultado.campanhas : [];
  const totais = campanhas.reduce(
    (acc, c) => ({
      custo: acc.custo + c.custo,
      cliques: acc.cliques + c.cliques,
      impressoes: acc.impressoes + c.impressoes,
      conversoes: acc.conversoes + c.conversoes,
    }),
    { custo: 0, cliques: 0, impressoes: 0, conversoes: 0 },
  );
  const moeda = campanhas[0]?.moeda;
  const fuso = campanhas[0]?.fuso;
  const contaId = resultado?.ok ? resultado.contaId : undefined;
  const ganhosPorCampanha = ganhosDasCampanhas(atribuicao, contaId, fuso, de, hoje);
  const ganhosDe = (c: CampanhaGoogle) => (c.fuso === fuso ? ganhosPorCampanha.get(c.id) : undefined);
  // Mesmos campos da tabela "Campanhas por investimento", desenhados em barras.
  const porInvestimento = [...campanhas].sort((a, b) => b.custo - a.custo);
  const comCustoPorGanho = campanhas
    .flatMap((c) => {
      const ganhos = ganhosDe(c);
      return ganhos ? [{ c, ganhos, custo: c.custo / ganhos }] : [];
    })
    .sort((a, b) => a.custo - b.custo);
  const mostrando = (exibidas: number, total: number) =>
    total > exibidas
      ? t("Mostrando {n} de {total}. A tabela abaixo tem todas.")
          .replace("{n}", String(exibidas))
          .replace("{total}", String(total))
      : undefined;

  return (
    <section
      className="grid min-w-0 gap-3 text-text lg:gap-4 [&_:focus-visible]:outline-2 [&_:focus-visible]:outline-offset-2 [&_:focus-visible]:outline-accent"
      aria-label={t("Desempenho das campanhas no Google")}
    >
      <header>
        <h2 className="font-display text-xl leading-tight font-[650] tracking-tight">{t("Desempenho das campanhas")}</h2>
        <p className="mt-1 text-[13px] leading-relaxed text-muted-foreground">
          {t("Investimento e resultados informados pelo Google para a conta selecionada.")}
        </p>
      </header>
      <div className="grid grid-cols-1 gap-2.5 sm:flex sm:flex-wrap sm:items-end [&_label]:grid [&_label]:min-w-0 [&_label]:gap-1 [&_label>span]:text-[11px] [&_label>span]:font-semibold [&_label>span]:text-muted-foreground">
        {conta && (
          <label className="sm:w-[260px]">
            <span>{t("Conta de anúncios")}</span>
            <select className={campoDoFiltro} value={customerId} onChange={(e) => setEscolha(e.target.value)}>
              {contas.map((item) => (
                <option value={item.customerId} key={item.customerId}>
                  {item.propria ? item.label : t("Conta de conversões")} · {item.customerId.replace(/^(\d{3})(\d{3})(\d{4})$/, "$1-$2-$3")}
                </option>
              ))}
            </select>
          </label>
        )}
        <label className="sm:w-[200px]">
          <span>{t("Período")}</span>
          <select className={campoDoFiltro} value={dias} onChange={(e) => setDias(Number(e.target.value))}>
            {[7, 30, 90].map((d) => (
              <option value={d} key={d}>
                {t("Últimos {n} dias").replace("{n}", String(d))}
              </option>
            ))}
          </select>
        </label>
        <Button
          type="button"
          // Desligado (consultando): cinza legível nos dois temas, em vez da tinta a 45%.
          className="sm:ml-auto disabled:cursor-wait disabled:border-border-control disabled:bg-surface-elevated disabled:text-text-muted disabled:opacity-100 disabled:shadow-none"
          onClick={() => setRevisao((r) => r + 1)}
          disabled={!resultado}
        >
          <ArrowClockwise aria-hidden />
          {t("Atualizar")}
        </Button>
      </div>
      {podeGerenciar && <ConexoesDeRelatorio key={customerId + "/" + conta?.propria} conta={conta} remover={remover} />}
      {!conta && (
        <p className="m-0 rounded-lg border border-border bg-surface p-[18px] text-sm">
          {podeGerenciar ? t("Conecte uma conta de leitura para consultar as campanhas.") : t("Peça a um administrador que conecte uma conta de leitura ao painel.")}
        </p>
      )}
      {conta && !resultado && (
        <p
          className="m-0 rounded-lg border border-border bg-surface p-[18px] text-sm"
          role="status"
        >
          {t("Consultando a conta do Google Ads…")}
        </p>
      )}
      {resultado && !resultado.ok && (
        <p className="m-0 rounded-lg border border-border bg-surface p-[18px] text-sm" role="alert">
          {t(resultado.detalhe)}
          {resultado.abrirConfiguracoes === false && " " + t("Peça a um administrador que revise a autorização de leitura desta conta.")}
        </p>
      )}
      {resultado?.ok && (
        <>
          <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1.5 text-xs text-muted-foreground sm:gap-3 [&_strong]:rounded-md [&_strong]:bg-accent-soft [&_strong]:px-2 [&_strong]:py-1 [&_strong]:text-accent">
            <strong>
              {t("Conta")} {resultado.contaId.replace(/^(\d{3})(\d{3})(\d{4})$/, "$1-$2-$3")}
            </strong>
            <span>
              {data.formatRange(new Date(de + "T00:00:00Z"), new Date(hoje + "T00:00:00Z"))
                .replace(/[\u2009\u202F]/g, " ")}
            </span>
            {fuso && (
              <span>
                {t("Fuso da conta")} · {fuso}
              </span>
            )}
          </div>
          {campanhas.length === 0 ? (
            <p className="m-0 rounded-lg border border-border bg-surface p-[18px] text-sm">
              {t("O Google não retornou campanhas para esta conta no período selecionado.")}
            </p>
          ) : (
            <>
              <FaixaDeNumeros colunas={4}>
                <CartaoDeNumero destaque rotulo={t("Investimento")} valor={moedaFormatada(locale, totais.custo, moeda)} />
                <CartaoDeNumero rotulo={t("Impressões")} valor={numero.format(totais.impressoes)} />
                <CartaoDeNumero rotulo={t("Cliques")} valor={numero.format(totais.cliques)} />
                <CartaoDeNumero rotulo={t("Conversões do Google")} valor={numero.format(totais.conversoes)} />
              </FaixaDeNumeros>
              <GradeDoPainel>
                <CelulaDoPainel colunas={6}>
                  <CartaoDoPainel className="h-full" titulo={t("Investimento por campanha")}
                    rodape={mostrando(Math.min(BARRAS_NO_PAINEL, porInvestimento.length), porInvestimento.length)}>
                    <BarrasDeRanking
                      rotulo={t("Investimento por campanha")}
                      linhas={porInvestimento.slice(0, BARRAS_NO_PAINEL).map((c) => ({
                        chave: c.id,
                        rotulo: c.nome || c.id,
                        valor: c.custo,
                        exibicao: moedaFormatada(locale, c.custo, c.moeda),
                      }))}
                    />
                  </CartaoDoPainel>
                </CelulaDoPainel>
                <CelulaDoPainel colunas={6}>
                  <CartaoDoPainel className="h-full" titulo={t("Custo por ganho")}
                    subtitulo={t("Investimento ÷ ganhos no CRM da campanha.")}
                    rodape={mostrando(Math.min(BARRAS_NO_PAINEL, comCustoPorGanho.length), comCustoPorGanho.length)}>
                    <BarrasDeRanking
                      rotulo={t("Custo por ganho")}
                      cor={corDaSerie(1)}
                      linhas={comCustoPorGanho.slice(0, BARRAS_NO_PAINEL).map(({ c, ganhos, custo }) => ({
                        chave: c.id,
                        rotulo: c.nome || c.id,
                        valor: custo,
                        exibicao: moedaFormatada(locale, custo, c.moeda),
                        depois: `· ${numero.format(ganhos)} ${ganhos === 1 ? t("ganho") : t("ganhos")}`,
                      }))}
                      textoVazio={t("Nenhuma campanha com ganhos no CRM neste período.")}
                    />
                  </CartaoDoPainel>
                </CelulaDoPainel>
              </GradeDoPainel>
              <CartaoDoPainel
                titulo={t("Campanhas por investimento")}
                ferramentas={
                  <span className="text-xs text-muted-foreground">
                    {campanhas.length} {campanhas.length === 1 ? t("campanha") : t("campanhas")}
                  </span>
                }
                rodape={
                  <div className="grid gap-1.5">
                    <p className="m-0">
                      {t(
                        "O custo por ganho divide o investimento pelos negócios criados no período e hoje marcados como ganhos no CRM. A comparação exige os mesmos IDs de conta e campanha e o mesmo fuso. O traço indica que faltam dados para calcular.",
                      )}
                    </p>
                    <p className="m-0">
                      {t(
                        "As conversões seguem as ações configuradas nesta conta do Google Ads. Os totais somam as campanhas exibidas, excluindo as removidas.",
                      )}
                      {campanhas.length === 200
                        ? " " + t("O relatório atingiu o limite das 200 campanhas de maior investimento.")
                        : ""}
                      {!moeda ? " " + t("O Google não informou a moeda da conta.") : ""}
                    </p>
                  </div>
                }
              >
                <div
                  className="overflow-x-auto rounded-sm border border-border max-lg:border-0"
                  tabIndex={0}
                  role="region"
                  aria-label={t("Tabela de campanhas do Google")}
                >
                  <table className={`w-full border-collapse text-[13px] [&_small]:mt-1 [&_small]:block [&_small]:text-xs [&_small]:font-normal [&_small]:text-muted-foreground [&_strong]:font-semibold [&_td]:border-t [&_td]:border-border [&_td]:p-2.5 [&_td]:text-right [&_td]:whitespace-nowrap [&_td]:tabular-nums min-[741px]:[&_td]:px-4 min-[741px]:[&_td]:py-3 [&_th]:border-t [&_th]:border-border [&_th]:p-2.5 [&_th]:text-right [&_th]:whitespace-nowrap min-[741px]:[&_th]:px-4 min-[741px]:[&_th]:py-3 [&_tr>:first-child]:text-left ${TABELA_LISTA_NO_CELULAR} max-lg:[&_td]:text-left max-lg:[&_td]:whitespace-normal`}>
                    <thead className="bg-surface-elevated text-xs text-muted-foreground [&_th]:font-semibold">
                      <tr>
                        <th scope="col">{t("Campanha")}</th>
                        <th scope="col">{t("Investimento")}</th>
                        <th scope="col">{t("Ganhos no CRM")}</th>
                        <th scope="col">{t("Custo por ganho")}</th>
                        <th scope="col">{t("Cliques")}</th>
                        <th scope="col">{t("Impressões")}</th>
                        <th scope="col">{t("Custo por clique")}</th>
                        <th scope="col">{t("Conversões do Google")}</th>
                      </tr>
                    </thead>
                    <tbody>
                      {campanhas.map((c) => {
                        const ganhos = ganhosDe(c);
                        return (
                          <tr key={c.id}>
                            <th scope="row">
                              <strong>{c.nome || c.id}</strong>
                              <small>
                                {t(statusCampanha[c.status] ?? c.status)} · ID {c.id}
                              </small>
                            </th>
                            <td>{moedaFormatada(locale, c.custo, c.moeda)}</td>
                            <td>{ganhos === undefined ? "—" : numero.format(ganhos)}</td>
                            <td>
                              {ganhos ? moedaFormatada(locale, c.custo / ganhos, c.moeda) : "—"}
                            </td>
                            <td>{numero.format(c.cliques)}</td>
                            <td>{numero.format(c.impressoes)}</td>
                            <td>
                              {c.cliques > 0
                                ? moedaFormatada(locale, c.custo / c.cliques, c.moeda)
                                : "—"}
                            </td>
                            <td>{numero.format(c.conversoes)}</td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </CartaoDoPainel>
            </>
          )}
        </>
      )}
    </section>
  );
}
