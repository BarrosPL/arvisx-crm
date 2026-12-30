"use client";

/**
 * O PAINEL DE VENDAS — Análise › Vendas.
 *
 * Uma tela só para "quanto vendi", montada como painel (protótipo aprovado
 * `docs/arvisx/prototipo/dashboards/vendas.html`, kit `@/components/painel`):
 * o filtro com os atalhos de período à vista, quatro números (Valor vendido em
 * destaque; Vendas e Valor vendido com a mini-curva do MESMO gráfico), o
 * gráfico do período e, logo abaixo, os rankings em barras e a lista das vendas
 * por funil e tag (o bloco do Faturamento, #4941), no MESMO período. As réguas de cada número estão em
 * `lib/relatorios/painel-de-vendas.ts`.
 *
 * O período inicial vem do SERVIDOR (`periodoInicial`), calculado no fuso da
 * empresa: ler o relógio do navegador num `useState` daria um número na
 * renderização do servidor e outro no navegador.
 */
import { useMemo, useState } from "react";

import { rotuloDoContato } from "@/lib/contacts/rotulo-do-contato";
import { rotuloDoMembro } from "@/lib/users/rotulo-do-atendente";
import { normalizarTagDoRelatorio } from "@/lib/relatorios/comercial";
import type { LinhaDeRanking } from "@/lib/relatorios/painel-de-vendas";
import {
  BarrasDeRanking,
  CartaoDeNumero,
  CartaoDoPainel,
  CelulaDoPainel,
  CurvaDoPeriodo,
  EsqueletoDoPainel,
  EstadoVazio,
  FaixaDeNumeros,
  GradeDoPainel,
  SeletorSegmentado,
  VerEmTabela,
  useFormatosDoPainel,
} from "@/components/painel";
import { Aviso } from "@/components/ui/aviso";
import { Button } from "@/components/ui/button";
import { Chip } from "@/components/ui/chip";
import { useTagDeIdioma } from "@/hooks/i18n/useLocaleDeData";
import { useT } from "@/hooks/i18n/useT";
import { usePainelDeVendas } from "@/hooks/reports/usePainelDeVendas";
import { ArrowClockwise } from "@/lib/ui/icons";
import {
  ATALHOS_DE_PERIODO,
  atalhoDoPeriodo,
  periodoDoAtalho,
  type AtalhoDePeriodo,
  type Periodo,
} from "@/lib/relatorios/atalhos-de-periodo";

import { SeletorDePeriodo } from "./SeletorDePeriodo";

import { TABELA_LISTA_NO_CELULAR } from "@/components/area/lista-no-celular";
type Metrica = "valor" | "vendas";

/** O recorte da tela: funil e tag ("" = todos). */
interface RecorteDeVendas {
  pipelineId: string;
  tag: string;
}

const CLASSE_DO_SELETOR =
  "w-full min-w-40 rounded-sm border border-border-control bg-surface px-3 py-2 text-[13px] text-text max-lg:min-h-11 lg:min-h-[38px] lg:w-auto";

/** Rótulo de cada campo do filtro (`.filters .field__label` do protótipo). */
const CLASSE_DO_ROTULO = "text-xs font-semibold text-text-subtle";

export function PainelDeVendas({ periodoInicial, tz }: { periodoInicial: Periodo; tz: string }) {
  const t = useT();
  const f = useFormatosDoPainel();
  const tagDeIdioma = useTagDeIdioma();
  const [periodo, setPeriodo] = useState<Periodo>(periodoInicial);
  const [recorte, setRecorte] = useState<RecorteDeVendas>({ pipelineId: "", tag: "" });
  const [metrica, setMetrica] = useState<Metrica>("valor");
  const { data, isLoading, isError, isFetching, isPlaceholderData } = usePainelDeVendas({ ...periodo, ...recorte });
  const painel = data?.data;
  // As OPÇÕES de funil e tag vêm da MESMA resposta: as vendas do período
  // inteiro (registradas e ganhos), antes do recorte.
  const opcoes = painel;

  // Funil ou tag que sumiu do período novo é zerado — só com a resposta do
  // período atual, nunca com a anterior de `keepPreviousData`.
  if (opcoes && !isPlaceholderData) {
    const funilSumiu = recorte.pipelineId !== "" && !opcoes.opcoes.pipeline_ids.includes(recorte.pipelineId);
    const tagSumiu = recorte.tag !== "" && !opcoes.opcoes.tags.includes(normalizarTagDoRelatorio(recorte.tag));
    if (funilSumiu || tagSumiu) {
      setRecorte({ pipelineId: funilSumiu ? "" : recorte.pipelineId, tag: tagSumiu ? "" : recorte.tag });
    }
  }
  const comRecorte = recorte.pipelineId !== "" || recorte.tag !== "";

  const periodoMudou = periodo.de !== periodoInicial.de || periodo.ate !== periodoInicial.ate;

  // Os atalhos ficam VISÍVEIS ao lado do período (e continuam dentro do
  // calendário). O ativo é o mesmo que o calendário marca.
  const rotuloDoAtalho: Record<AtalhoDePeriodo, string> = {
    hoje: t("Hoje"),
    "7d": t("7 dias"),
    "30d": t("30 dias"),
    mes: t("Este mês"),
    mes_passado: t("Mês passado"),
  };
  const atalhoAtivo = atalhoDoPeriodo(periodo, new Date(), tz);

  const rotuloDoPonto = useMemo(() => {
    const dia = new Intl.DateTimeFormat(tagDeIdioma, { day: "2-digit", month: "short", timeZone: "UTC" });
    const mes = new Intl.DateTimeFormat(tagDeIdioma, { month: "short", year: "2-digit", timeZone: "UTC" });
    return (chave: string) =>
      chave.length === 7
        ? mes.format(new Date(`${chave}-01T00:00:00Z`))
        : dia.format(new Date(`${chave}T00:00:00Z`));
  }, [tagDeIdioma]);

  const moeda = painel?.moeda ?? "BRL";
  const porMes = painel?.granularidade === "mes";
  const tituloDoGrafico = porMes ? t("Vendas por mês") : t("Vendas por dia");
  const serie = painel?.serie ?? [];

  return (
    <div className="flex flex-col gap-3 lg:gap-4" data-testid="painel-de-vendas">
      {/* ── O período e o recorte, num cartão só: valem para tudo abaixo ──── */}
      <CartaoDoPainel className="p-3 lg:px-3.5 lg:py-3">
        <div
          className="grid grid-cols-2 items-end gap-2 lg:flex lg:flex-wrap"
          data-testid="recorte-do-painel"
        >
          <div className="col-span-2 grid min-w-0 gap-1 [&>button]:w-full lg:[&>button]:w-auto">
            <span className={CLASSE_DO_ROTULO}>{t("Período")}</span>
            <SeletorDePeriodo periodo={periodo} tz={tz} aoMudar={setPeriodo} />
          </div>
          <div className="col-span-2 grid min-w-0 gap-1">
            <span className={CLASSE_DO_ROTULO}>{t("Atalhos")}</span>
            <div className="flex flex-wrap gap-2" role="group" aria-label={t("Atalhos")}>
              {ATALHOS_DE_PERIODO.map((atalho) => (
                <Chip
                  key={atalho}
                  ligado={atalhoAtivo === atalho}
                  data-testid={`atalho-visivel-${atalho}`}
                  onClick={() => setPeriodo(periodoDoAtalho(atalho, new Date(), tz))}
                  className="max-lg:min-h-11 lg:min-h-[38px]"
                >
                  {rotuloDoAtalho[atalho]}
                </Chip>
              ))}
            </div>
          </div>
          <label className="grid min-w-0 gap-1">
            <span className={CLASSE_DO_ROTULO}>{t("Funil")}</span>
            <select
              value={recorte.pipelineId}
              data-testid="painel-funil"
              onChange={(e) => setRecorte((r) => ({ ...r, pipelineId: e.target.value }))}
              className={CLASSE_DO_SELETOR}
            >
              <option value="">{t("Todos os funis")}</option>
              {(opcoes?.opcoes.pipeline_ids ?? []).map((id) => (
                <option key={id} value={id}>
                  {opcoes?.nomes_dos_funis[id] ?? t("Funil sem nome")}
                </option>
              ))}
            </select>
          </label>
          <label className="grid min-w-0 gap-1">
            <span className={CLASSE_DO_ROTULO}>{t("Tag")}</span>
            <select
              value={recorte.tag}
              data-testid="painel-tag"
              onChange={(e) => setRecorte((r) => ({ ...r, tag: e.target.value }))}
              className={CLASSE_DO_SELETOR}
            >
              <option value="">{t("Todas as tags")}</option>
              {(opcoes?.opcoes.tags ?? []).map((tag) => (
                <option key={tag} value={tag}>
                  {tag}
                </option>
              ))}
            </select>
          </label>
          <div className="col-span-2 flex flex-wrap items-center gap-2 lg:ml-auto">
            {isFetching && !isLoading ? (
              <span className="text-xs text-text-muted">{t("Atualizando…")}</span>
            ) : null}
            {/* Sempre à vista, como no protótipo; sem nada para restaurar, fica desligado. */}
            <Button
              type="button"
              variant="ghost"
              size="sm"
              data-testid="painel-limpar"
              disabled={!comRecorte && !periodoMudou}
              onClick={() => {
                setRecorte({ pipelineId: "", tag: "" });
                setPeriodo(periodoInicial);
              }}
              className="max-lg:flex-1"
            >
              <ArrowClockwise aria-hidden />
              {t("Restaurar filtros")}
            </Button>
          </div>
        </div>
      </CartaoDoPainel>

      {isLoading ? (
        <>
          <EsqueletoDoPainel forma="numeros" />
          <EsqueletoDoPainel forma="grafico" />
        </>
      ) : isError || !painel ? (
        <p className="text-sm text-destructive">{t("Erro ao carregar o painel de vendas.")}</p>
      ) : (
        <>
          {/* ── Os números: Valor vendido em destaque, com a curva do gráfico ── */}
          <FaixaDeNumeros colunas={4}>
            <CartaoDeNumero
              testId="cartao-vendas"
              rotulo={t("Vendas")}
              valor={f.inteiro(painel.vendas)}
              curva={serie.map((p) => p.vendas)}
            />
            <CartaoDeNumero
              testId="cartao-valor"
              rotulo={t("Valor vendido")}
              valor={
                // No celular o cartão tem ~150px: o número desce um tamanho e pode
                // quebrar, para nunca passar do recuo do cartão (nem a curva junto).
                <span data-valor-que-cabe className="max-lg:text-[1.375rem] [overflow-wrap:anywhere]">
                  {f.dinheiro(painel.vendido_centavos, painel.moeda)}
                </span>
              }
              destaque
              curva={serie.map((p) => p.centavos)}
            />
            <CartaoDeNumero
              testId="cartao-ticket"
              rotulo={t("Ticket médio")}
              valor={
                painel.ticket_medio_centavos === null ? null : (
                  <span className="[overflow-wrap:anywhere]">{f.dinheiro(painel.ticket_medio_centavos, painel.moeda)}</span>
                )
              }
            />
            <CartaoDeNumero
              testId="cartao-conversao"
              rotulo={t("Taxa de fechamento")}
              valor={painel.conversao === null ? null : f.porcentagem(painel.conversao)}
              nota={`${f.inteiro(painel.negocios_ganhos)} ${t("ganhos")} · ${f.inteiro(painel.perdidos)} ${t("perdidos")}`}
            />
          </FaixaDeNumeros>

          {/* ── O gráfico ───────────────────────────────────────────────────── */}
          <CartaoDoPainel
            titulo={tituloDoGrafico}
            ferramentas={
              <SeletorSegmentado
                rotulo={t("Medida")}
                valor={metrica}
                aoMudar={setMetrica}
                opcoes={[
                  { valor: "valor", rotulo: t("Valor"), testId: "metrica-valor" },
                  { valor: "vendas", rotulo: t("Quantidade"), testId: "metrica-vendas" },
                ]}
              />
            }
          >
            {painel.vendas === 0 ? (
              <EstadoVazio texto={t("Nenhuma venda no período.")} testId="sem-vendas" />
            ) : (
              <div className="grid gap-2" data-testid="grafico-de-vendas">
                <CurvaDoPeriodo
                  titulo={tituloDoGrafico}
                  rotulos={serie.map((p) => rotuloDoPonto(p.chave))}
                  series={[
                    metrica === "valor"
                      ? { nome: t("Valor"), valores: serie.map((p) => p.centavos) }
                      : { nome: t("Vendas"), valores: serie.map((p) => p.vendas) },
                  ]}
                  formatarValor={metrica === "valor" ? (v) => f.dinheiro(v, moeda) : f.inteiro}
                  formatarEixo={metrica === "valor" ? (v) => f.dinheiroCompacto(v, moeda) : f.compacto}
                  semTabela
                />
                {/* A tabela traz as duas medidas de uma vez (Valor e Vendas). */}
                <VerEmTabela
                  legenda={tituloDoGrafico}
                  colunas={[porMes ? t("Mês") : t("Dia"), t("Valor"), t("Vendas")]}
                  linhas={serie
                    .filter((p) => p.vendas > 0)
                    .map((p) => [rotuloDoPonto(p.chave), f.dinheiro(p.centavos, moeda), f.inteiro(p.vendas)])}
                />
              </div>
            )}
          </CartaoDoPainel>

          {/* ── O que ficou fora, dito em vez de escondido ──────────────────── */}
          {(painel.vendas_sem_valor > 0 || painel.excluidos.outra_moeda > 0 || painel.truncado) && (
            <div className="grid gap-2" data-testid="avisos-do-painel">
              {painel.vendas_sem_valor > 0 && (
                <Aviso tipo="warning">
                  {f.inteiro(painel.vendas_sem_valor)}{" "}
                  {t("venda(s) sem valor preenchido: contam em Vendas, mas não no valor nem no ticket médio.")}
                </Aviso>
              )}
              {painel.excluidos.outra_moeda > 0 && (
                <Aviso tipo="warning">
                  {f.inteiro(painel.excluidos.outra_moeda)}{" "}
                  {t("venda(s) em outra moeda: contam em Vendas, mas não no valor.")}
                  {(painel.vendido_em_outras_moedas ?? []).length > 0 && (
                    <span className="block" data-testid="vendido-em-outras-moedas">
                      {t("Vendido em outras moedas, sem conversão:")}{" "}
                      {(painel.vendido_em_outras_moedas ?? [])
                        .map((m) => `${f.dinheiro(m.centavos, m.moeda)} (${f.inteiro(m.vendas)})`)
                        .join(" · ")}
                    </span>
                  )}
                </Aviso>
              )}
              {painel.truncado && (
                <Aviso tipo="warning">
                  {t("Período com muitos negócios: a leitura parou no limite e os números podem estar incompletos.")}
                </Aviso>
              )}
            </div>
          )}
        </>
      )}

      {/* ── Rankings e a lista — da MESMA lista de vendas dos cartões ─────── */}
      {painel && painel.vendas > 0 && (
        <>
          <GradeDoPainel>
            <CelulaDoPainel colunas={4}>
              <Ranking
                titulo={t("Tags que mais vendem")}
                testId="ranking-tags"
                linhas={painel.rankings.tags}
                rotulo={(chave) => chave}
                formatar={(c) => f.dinheiro(c, painel.moeda)}
                aoClicar={(chave) => setRecorte((r) => ({ ...r, tag: chave }))}
                tituloDoClique={t("Ver as vendas desta tag")}
              />
            </CelulaDoPainel>
            <CelulaDoPainel colunas={4}>
              <Ranking
                titulo={t("Clientes que mais compram")}
                testId="ranking-clientes"
                linhas={painel.rankings.clientes}
                rotulo={(chave) => nomeDoContato(painel.contatos[chave], t)}
                formatar={(c) => f.dinheiro(c, painel.moeda)}
              />
            </CelulaDoPainel>
            <CelulaDoPainel colunas={4}>
              <Ranking
                titulo={t("Funis que mais vendem")}
                testId="ranking-funis"
                linhas={painel.rankings.funis}
                rotulo={(chave) => painel.nomes_dos_funis[chave] ?? t("Funil sem nome")}
                formatar={(c) => f.dinheiro(c, painel.moeda)}
              />
            </CelulaDoPainel>
          </GradeDoPainel>

          <CartaoDoPainel
            data-testid="lista-do-painel"
            titulo={`${t("Vendas")} (${f.inteiro(painel.vendas_no_recorte)})`}
            rodape={
              painel.vendas_no_recorte > painel.lista.length
                ? `${t("Mostrando as vendas mais recentes:")} ${painel.lista.length}`
                : undefined
            }
          >
            <div className="overflow-x-auto">
              <table className={`w-full text-[13px] ${TABELA_LISTA_NO_CELULAR}`}>
                <thead className="text-left text-xs text-text-subtle">
                  <tr>
                    <th className="py-1.5 pr-3 font-semibold">{t("Data")}</th>
                    <th className="py-1.5 pr-3 font-semibold">{t("Cliente")}</th>
                    <th className="py-1.5 pr-3 font-semibold">{t("Negócio")}</th>
                    <th className="py-1.5 pr-3 font-semibold">{t("Funil")}</th>
                    <th className="py-1.5 pr-3 font-semibold">{t("Vendedor")}</th>
                    <th className="py-1.5 pr-3 font-semibold">{t("Tags")}</th>
                    <th className="py-1.5 text-right font-semibold">{t("Valor")}</th>
                  </tr>
                </thead>
                <tbody>
                  {painel.lista.map((v) => (
                    <tr key={`${v.origem}-${v.id}`} className="border-t border-border" data-origem={v.origem}>
                      <td className="py-2 pr-3 tabular-nums">{rotuloDoPonto(v.dia)}</td>
                      <td className="py-2 pr-3">{nomeDoContato(v.contact_id ? painel.contatos[v.contact_id] : undefined, t)}</td>
                      <td className="py-2 pr-3">
                        {v.titulo ?? "—"}
                        <small className="ml-1 text-xs text-text-subtle">
                          · {v.origem === "registrada" ? t("venda registrada") : t("card ganho")}
                        </small>
                      </td>
                      <td className="py-2 pr-3">
                        {v.pipeline_id ? (painel.nomes_dos_funis[v.pipeline_id] ?? t("Funil sem nome")) : "—"}
                      </td>
                      <td className="py-2 pr-3" data-testid="vendedor-da-venda">
                        {v.vendedor_user_id
                          ? rotuloDoMembro({ full_name: painel.vendedores?.[v.vendedor_user_id] ?? null, email: null, user_id: v.vendedor_user_id }, t)
                          : <span className="text-text-muted">{t("Sem vendedor")}</span>}
                      </td>
                      <td className="py-2 pr-3">
                        {v.tags.length === 0 ? (
                          <span className="text-text-subtle">—</span>
                        ) : (
                          <div className="flex flex-wrap gap-1">
                            {v.tags.map((tag) => (
                              <span key={tag} className="rounded-full border border-border bg-surface-elevated px-2 py-0.5 text-xs">
                                {tag}
                              </span>
                            ))}
                          </div>
                        )}
                      </td>
                      {/* No celular o valor vai numa linha própria, sem o "·" solto no começo. */}
                      <td className="py-2 text-right font-semibold tabular-nums max-lg:basis-full max-lg:text-left max-lg:before:content-none!">
                        {v.centavos === null && v.outra_moeda ? (
                          f.dinheiro(v.outra_moeda.centavos, v.outra_moeda.moeda)
                        ) : v.centavos === null ? (
                          <span className="font-normal text-text-muted">{t("outra moeda")}</span>
                        ) : v.centavos === 0 ? (
                          <span className="font-normal text-text-muted">{t("sem valor")}</span>
                        ) : (
                          f.dinheiro(v.centavos, painel.moeda)
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </CartaoDoPainel>
        </>
      )}
    </div>
  );
}

/** Um ranking em barras (valor · quantidade); clicar na linha, quando há `aoClicar`, recorta a tela. */
function Ranking({
  titulo,
  testId,
  linhas,
  rotulo,
  formatar,
  aoClicar,
  tituloDoClique,
}: {
  titulo: string;
  testId: string;
  linhas: LinhaDeRanking[];
  rotulo: (chave: string) => string;
  formatar: (centavos: number) => string;
  aoClicar?: (chave: string) => void;
  tituloDoClique?: string;
}) {
  return (
    <CartaoDoPainel titulo={titulo} data-testid={testId} className="h-full">
      <BarrasDeRanking
        rotulo={titulo}
        textoVazio="—"
        linhas={linhas.map((l) => ({
          chave: l.chave,
          rotulo: rotulo(l.chave),
          valor: l.centavos,
          exibicao: formatar(l.centavos),
          depois: `· ${l.vendas}`,
          aoClicar: aoClicar ? () => aoClicar(l.chave) : undefined,
          dica: aoClicar ? tituloDoClique : undefined,
        }))}
      />
    </CartaoDoPainel>
  );
}

function nomeDoContato(
  contato: { display_name: string | null; name: string | null; phone_number: string | null } | undefined,
  t: (texto: string) => string,
): string {
  if (!contato) return t("Sem contato");
  return rotuloDoContato(contato, t);
}
