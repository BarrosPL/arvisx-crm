"use client";

import { format } from "date-fns";
import { type ReactNode, useEffect, useMemo, useState } from "react";

import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { useLocaleDeData } from "@/hooks/i18n/useLocaleDeData";
import { Paginacao } from "@/components/ui/paginacao";
import { useT } from "@/hooks/i18n/useT";
import { CaretDown, CaretUp } from "@/lib/ui/icons";
import {
  armazenamentoLocal,
  gravarOrdemLembrada,
  lerOrdemLembrada,
} from "@/lib/plataformas-de-anuncio/meta/ordem-lembrada";
import {
  ORDEM_DA_COLUNA,
  ORDEM_PADRAO,
  type ColunaOrdenavel,
  type CriterioDeOrdenacao,
  direcaoDoCriterio,
  ordenarCampanhas,
  proximoCriterioDaColuna,
  rotuloDoIndicador,
} from "@/lib/plataformas-de-anuncio/meta/tabela-de-campanhas";
import type { LinhaDeCampanha } from "@/lib/plataformas-de-anuncio/types";

import { CartaoDoPainel, SeletorSegmentado, useFormatosDoPainel } from "@/components/painel";
import { ChartLineUp } from "@/lib/ui/icons";

import type { FiltroDeGasto } from "./PainelDasCampanhas";
/**
 * As 16 colunas.
 *
 * ─── A regra que atravessa o arquivo inteiro: ausência vira "—" ─────────────
 *
 * Nenhum `?? 0` aqui. Campanha que não veiculou volta da plataforma sem `cpm`,
 * sem `ctr` e sem `cpc`, e campanha sem vídeo volta sem as métricas de vídeo —
 * quatro das sete campanhas da conta sondada estavam no primeiro caso. Escrever
 * "0,00%" onde não houve medição é uma afirmação falsa com aparência de dado, e
 * quem lê não tem como distinguir de um zero real. "—" é a verdade e não custa
 * nada.
 */

/**
 * `effective_status` → português.
 *
 * O vocabulário é da plataforma e vale a pena traduzir por inteiro: os valores
 * compostos (`CAMPAIGN_PAUSED`, `ADSET_PAUSED`) são justamente os que explicam
 * por que uma campanha "ativa" não está entregando, que é a pergunta que traz
 * alguém a esta tela.
 */
export const ESTADO_LEGIVEL: Record<string, string> = {
  ACTIVE: "Ativa",
  PAUSED: "Pausada",
  DELETED: "Excluída",
  ARCHIVED: "Arquivada",
  IN_PROCESS: "Em processamento",
  WITH_ISSUES: "Com problemas",
  CAMPAIGN_PAUSED: "Campanha pausada",
  ADSET_PAUSED: "Conjunto pausado",
  DISAPPROVED: "Reprovada",
  PENDING_REVIEW: "Em análise",
  PREAPPROVED: "Pré-aprovada",
  PENDING_BILLING_INFO: "Aguardando dados de cobrança",
};

/**
 * Verde só para quem está realmente entregando; âmbar para o que pede atenção.
 *
 * A etiqueta (`.tag` do protótipo dos painéis) usa só tokens de status, que já
 * têm par no tema escuro. Estado sem tom fica na etiqueta neutra.
 */
const TOM_DO_ESTADO: Record<string, string> = {
  ACTIVE: "bg-success-bg text-success",
  WITH_ISSUES: "bg-warning-bg text-warning",
  DISAPPROVED: "bg-error-bg text-error",
  PENDING_BILLING_INFO: "bg-warning-bg text-warning",
  PENDING_REVIEW: "bg-warning-bg text-warning",
};

/**
 * No celular cada campanha vira um CARTÃO com as 16 métricas (protótipo dos
 * painéis, `.rt` abaixo de 640px): rótulo à esquerda (o `data-l` da célula),
 * valor à direita, nada rola para o lado. Diferente de `TABELA_LISTA_NO_CELULAR`
 * (linha de meta sem rótulo): com 16 números, sem o rótulo ninguém sabe qual é
 * qual. De `lg` para cima a tabela do computador fica como era.
 */
const CARTAO_NO_CELULAR = [
  "max-lg:block",
  "max-lg:[&_thead]:hidden",
  "max-lg:[&_tbody]:block",
  "max-lg:[&_tr]:block max-lg:[&_tr]:border-b max-lg:[&_tr]:border-border max-lg:[&_tr]:px-3 max-lg:[&_tr]:py-2.5 max-lg:[&_tr:last-child]:border-b-0",
  "max-lg:[&_td]:flex max-lg:[&_td]:h-auto max-lg:[&_td]:items-baseline max-lg:[&_td]:justify-between max-lg:[&_td]:gap-3 max-lg:[&_td]:border-0 max-lg:[&_td]:px-0 max-lg:[&_td]:py-[3px] max-lg:[&_td]:text-right max-lg:[&_td]:whitespace-normal max-lg:[&_td]:[overflow-wrap:anywhere]",
  "max-lg:[&_td]:before:max-w-[48%] max-lg:[&_td]:before:shrink-0 max-lg:[&_td]:before:text-left max-lg:[&_td]:before:text-xs max-lg:[&_td]:before:font-semibold max-lg:[&_td]:before:text-text-subtle max-lg:[&_td]:before:content-[attr(data-l)]",
  "max-lg:[&_td:first-child]:block max-lg:[&_td:first-child]:pb-1.5 max-lg:[&_td:first-child]:text-left max-lg:[&_td:first-child]:before:hidden",
].join(" ");

const TRACO = "—";

function Numero({ valor, casas = 0 }: { valor: number | null; casas?: number }) {
  if (valor === null) return <span className="text-muted-foreground">{TRACO}</span>;
  return (
    <>
      {valor.toLocaleString("pt-BR", {
        minimumFractionDigits: casas,
        maximumFractionDigits: casas,
      })}
    </>
  );
}

/**
 * Cabeçalho que ordena pelo clique (#3911, item 2).
 *
 * ─── Por que o `aria-sort` mora no `th`, e não no botão ─────────────────────
 *
 * `aria-sort` é atributo de CÉLULA de cabeçalho (`columnheader`): é ali que o
 * leitor de tela lê "ordenado do maior para o menor" ao percorrer a tabela. No
 * botão (que é o padrão de `ContactsTable`) ele é aceito pelo navegador e
 * ignorado pela tecnologia assistiva, então a seta nunca é anunciada.
 *
 * A seta desenhada é enfeite (`aria-hidden`): quem não vê a tela recebe a
 * mesma informação pelo `aria-sort`.
 */
function CabecalhoOrdenavel({
  rotulo,
  coluna,
  criterio,
  aoOrdenar,
  className,
}: {
  rotulo: string;
  coluna: ColunaOrdenavel;
  criterio: CriterioDeOrdenacao;
  aoOrdenar: (coluna: ColunaOrdenavel) => void;
  className?: string;
}) {
  const { primeiro, segundo } = ORDEM_DA_COLUNA[coluna];
  const ativa = criterio === primeiro || criterio === segundo;
  const direcao = ativa ? direcaoDoCriterio(criterio) : null;
  const apagado = "text-muted-foreground";
  const aceso = "text-foreground";

  return (
    <TableHead
      className={className}
      aria-sort={direcao === "asc" ? "ascending" : direcao === "desc" ? "descending" : "none"}
    >
      <button
        type="button"
        onClick={() => aoOrdenar(coluna)}
        className="inline-flex items-center gap-1 font-medium hover:text-foreground"
      >
        {rotulo}
        <span className="inline-flex flex-col -space-y-1" aria-hidden>
          <CaretUp size={12} weight="bold" className={direcao === "asc" ? aceso : apagado} />
          <CaretDown size={12} weight="bold" className={direcao === "desc" ? aceso : apagado} />
        </span>
      </button>
    </TableHead>
  );
}

function Percentual({
  valor,
  casas = 2,
  titulo,
}: {
  valor: number | null;
  casas?: number;
  /**
   * Por que a célula está vazia, quando ela está vazia por FALTA e não por zero.
   *
   * Vem da ressalva da leitura (`avisos` da resposta): "—" sozinho não separa
   * "a plataforma não devolveu esta métrica" de "esta campanha não mediu", e é
   * essa diferença que muda a ação de quem opera.
   */
  titulo?: string;
}) {
  if (valor === null)
    return (
      <span className="text-muted-foreground" title={titulo}>
        {TRACO}
      </span>
    );
  return (
    <>
      {valor.toLocaleString("pt-BR", {
        minimumFractionDigits: casas,
        maximumFractionDigits: casas,
      })}
      %
    </>
  );
}

interface Props {
  linhas: LinhaDeCampanha[];
  /**
   * A moeda da CONTA, não a da instalação.
   *
   * Um token pode alcançar conta em USD e conta em BRL ao mesmo tempo. Formatar
   * tudo em real mostraria "R$ 364,63" para um gasto que foi em dólar — número
   * errado com aparência de certo, que é o pior erro possível numa tela de
   * custo. Vem de `/me/adaccounts`, por conta.
   */
  moeda: string;
  /**
   * Ressalvas da leitura, como a rota as devolve (`avisos`).
   *
   * Hoje só a coluna do Connect rate usa isto: quando a plataforma recusa os
   * campos da métrica, o número é AUSENTE (não zero) e a célula precisa dizer
   * isso no hover, em vez de mostrar um "—" mudo que parece medição faltando.
   */
  avisos?: string[];
  /** Rodapé do cartão ("Período · lido em"), que a tela monta. */
  rodape?: ReactNode;
  /**
   * O seletor "Com gasto · Todas" (protótipo `ads-desempenho`). Controlado pela
   * tela quando ela passa os dois — o "Ver todas na tabela" do painel põe a
   * tabela em "Todas". Sem eles, a tabela guarda o próprio estado. Abre em
   * "Com gasto".
   */
  filtroDeGasto?: FiltroDeGasto;
  aoMudarFiltroDeGasto?: (filtro: FiltroDeGasto) => void;
}

/** O gasto que conta como "Com gasto": medido e maior que zero. */
function gastou(linha: LinhaDeCampanha): boolean {
  return linha.gasto !== null && linha.gasto > 0;
}

export function TabelaDeCampanhas({
  linhas,
  moeda,
  avisos,
  rodape,
  filtroDeGasto,
  aoMudarFiltroDeGasto,
}: Props) {
  const t = useT();
  const f = useFormatosDoPainel();
  const [filtroProprio, setFiltroProprio] = useState<FiltroDeGasto>("com");
  const quantasGastaram = useMemo(() => linhas.filter(gastou).length, [linhas]);
  // Leitura sem nenhum gasto (conta parada no período): "Com gasto" esvaziaria
  // a tabela com uma frase que não é verdade ("nenhuma ativa"). Ela abre em
  // "Todas", que é o que existe para ler.
  const filtroEscolhido = filtroDeGasto ?? filtroProprio;
  const filtro: FiltroDeGasto = quantasGastaram === 0 ? "todas" : filtroEscolhido;
  const localeDaData = useLocaleDeData();

  /**
   * A ordenação é ESCOLHA DE LEITURA, não dado: mora no componente e não
   * atravessa a requisição. Quem lembra dela é o NAVEGADOR (#4480), pelo mesmo
   * `localStorage` do grupo fechado do menu — coluna de preferência no servidor
   * ficou fora do escopo da issue.
   *
   * A leitura é num `useEffect`, nunca no inicializador do estado: no servidor
   * não há `localStorage`, e ler na inicialização faria o HTML servido divergir
   * do primeiro render do cliente (erro de hidratação). Antes do efeito vale
   * `ORDEM_PADRAO`, que é também a ordem em que `linhas` já chega.
   */
  const [criterio, setCriterio] = useState<CriterioDeOrdenacao>(ORDEM_PADRAO);
  useEffect(() => {
    const lembrada = lerOrdemLembrada(armazenamentoLocal());
    if (lembrada !== ORDEM_PADRAO) setCriterio(lembrada);
  }, []);
  const linhasOrdenadas = useMemo(() => ordenarCampanhas(linhas, criterio), [linhas, criterio]);

  /**
   * "Só ativas" (#4412) recorta a lista JÁ ORDENADA: o filtro não mexe na
   * ordem, então marcar a caixa mantém o que o seletor escolheu. Desmarcada por
   * padrão, e sem memória entre visitas — guardar a escolha é outra fatia.
   */
  const [soAtivas, setSoAtivas] = useState(false);
  const linhasVisiveis = useMemo(
    () =>
      linhasOrdenadas.filter(
        (linha) =>
          (filtro === "todas" || gastou(linha)) && (!soAtivas || linha.status === "ACTIVE"),
      ),
    [linhasOrdenadas, soAtivas, filtro],
  );

  function trocarFiltroDeGasto(novo: FiltroDeGasto) {
    setFiltroProprio(novo);
    aoMudarFiltroDeGasto?.(novo);
    setPagina(1);
  }
  const [pagina, setPagina] = useState(1);
  const [tamanho, setTamanho] = useState(20);
  const totalDePaginas = Math.max(1, Math.ceil(linhasVisiveis.length / tamanho));
  const paginaAtual = Math.min(pagina, totalDePaginas);
  const linhasDaPagina = linhasVisiveis.slice((paginaAtual - 1) * tamanho, paginaAtual * tamanho);

  /** Troca e grava no mesmo gesto: a escolha vale já e sobrevive ao próximo F5. */
  function trocarCriterio(novo: CriterioDeOrdenacao) {
    setCriterio(novo);
    setPagina(1);
    gravarOrdemLembrada(armazenamentoLocal(), novo);
  }

  /**
   * O clique no cabeçalho cai na MESMA troca do seletor.
   *
   * Dois controles, um estado: se o cabeçalho tivesse um `useState` próprio, o
   * seletor passaria a mentir sobre a ordem desenhada e o `localStorage`
   * guardaria só a metade que ninguém está vendo.
   */
  function ordenarPorColuna(coluna: ColunaOrdenavel) {
    trocarCriterio(proximoCriterioDaColuna(coluna, criterio));
  }

  /**
   * A ressalva da leitura, quando existe: é o `title` do "—" da coluna do
   * Connect rate. Sem ela, "não veio da plataforma" e "mediu zero" ficam
   * idênticos na tela — e o erro invisível é pior que o visível.
   */
  const ressalvaDoConnectRate = avisos?.length ? avisos.join(" ") : undefined;

  const dinheiro = (valor: number | null, casas = 2) => {
    if (valor === null) return <span className="text-muted-foreground">{TRACO}</span>;
    return (
      <>
        {valor.toLocaleString("pt-BR", {
          style: "currency",
          currency: moeda,
          minimumFractionDigits: casas,
          maximumFractionDigits: casas,
        })}
      </>
    );
  };

  const estado = (valor: string | null) => {
    if (!valor) return <span className="text-muted-foreground">{TRACO}</span>;
    return (
      <span
        className={`inline-flex h-6 items-center rounded-[5px] px-2 text-xs font-semibold whitespace-nowrap ${TOM_DO_ESTADO[valor] ?? "bg-surface-elevated text-text-muted"}`}
      >
        {t(ESTADO_LEGIVEL[valor] ?? valor)}
      </span>
    );
  };

  /**
   * O `start_time` da plataforma (`2026-08-14T00:00:00-0300`) → "dd/MM/yyyy", no
   * idioma de quem lê.
   *
   * O DIA vem do próprio texto, não do instante: a plataforma escreve a hora no
   * fuso da CONTA de anúncios, e é nesse fuso que o Gerenciador mostra a data.
   * Converter para o fuso do navegador faria a campanha que começou à meia-noite
   * de São Paulo aparecer na véspera para quem abre a tela de outro fuso.
   *
   * Texto que não começa por uma data de calendário válida vira "—", como nas
   * outras colunas — e nunca chega ao `format`, que LANÇA com data inválida e
   * derrubaria a tabela inteira por causa de uma célula.
   */
  const inicio = (valor: string | null) => {
    const traco = <span className="text-muted-foreground">{TRACO}</span>;
    const pedacos = valor ? /^(\d{4})-(\d{2})-(\d{2})/.exec(valor) : null;
    const [ano, mes, diaDoMes] = (pedacos ?? []).slice(1).map(Number);
    if (ano === undefined || mes === undefined || diaDoMes === undefined) return traco;
    const dia = new Date(ano, mes - 1, diaDoMes);
    // 2026-02-31 vira 03/03 no `Date`: data que não existe no calendário é "—".
    if (dia.getFullYear() !== ano || dia.getMonth() !== mes - 1 || dia.getDate() !== diaDoMes) {
      return traco;
    }
    return <>{format(dia, "dd/MM/yyyy", { locale: localeDaData })}</>;
  };

  if (linhas.length === 0) {
    /*
      Vazio tem duas causas opostas e dizer só "nenhuma campanha" esconderia a
      segunda: ou a conta não tem campanha nenhuma, ou tem e nenhuma delas
      existia no período escolhido. A segunda se resolve mudando o período, e
      quem não souber disso vai concluir que a integração está quebrada.

      Desenho do `.vazio` do protótipo `ads-desempenho`: ícone, título, a mesma
      frase de sempre e o carimbo "Período · lido em" embaixo.
    */
    return (
      <section
        data-testid="meta-ads-vazio"
        className="grid justify-items-center gap-2 rounded-md border border-dashed border-border-strong bg-surface px-4 py-7 text-center"
      >
        <span
          aria-hidden
          className="grid size-11 place-items-center rounded-full bg-surface-elevated text-text-subtle"
        >
          <ChartLineUp size={22} />
        </span>
        <h2 className="font-display text-base font-[650]">{t("Nenhuma campanha neste período")}</h2>
        <p className="max-w-[520px] text-[13px] text-text-muted">
          {t(
            "Nenhuma campanha neste período. Ou a conta ainda não tem campanhas, ou elas foram criadas depois da data escolhida.",
          )}
        </p>
        {rodape ? <p className="mt-1 text-xs leading-[1.45] text-text-subtle">{rodape}</p> : null}
      </section>
    );
  }

  return (
    <CartaoDoPainel
      titulo={t("Campanhas")}
      rodape={rodape}
      ferramentas={
        /*
          O controle mora no cabeçalho do cartão, fora do contêiner de scroll:
          são 16 colunas, e dentro do `overflow-x-auto` ele rolaria junto, ficando
          fora da tela justamente em tela estreita, que é onde ele mais importa.
        */
        <>
          <SeletorSegmentado<FiltroDeGasto>
            rotulo={t("Campanhas")}
            testId="meta-ads-tabela-filtro-de-gasto"
            className="max-lg:basis-full"
            valor={filtro}
            aoMudar={trocarFiltroDeGasto}
            opcoes={[
              {
                valor: "com",
                rotulo: (
                  <>
                    {t("Com gasto")}
                    <span className="font-mono text-[11px] font-medium text-text-subtle">
                      {f.inteiro(quantasGastaram)}
                    </span>
                  </>
                ),
              },
              {
                valor: "todas",
                rotulo: (
                  <>
                    {t("Todas")}
                    <span className="font-mono text-[11px] font-medium text-text-subtle">
                      {f.inteiro(linhas.length)}
                    </span>
                  </>
                ),
              },
            ]}
          />
          <label className="flex min-h-11 shrink-0 items-center gap-2 text-sm text-text-muted lg:mr-2 lg:min-h-0">
            <input
              type="checkbox"
              checked={soAtivas}
              onChange={(evento) => {
                setSoAtivas(evento.target.checked);
                setPagina(1);
              }}
              className="size-4 accent-[var(--color-accent)]"
            />
            {t("Só ativas")}
          </label>
          {/*
          O protótipo do painel mostra só o seletor; o rótulo "Ordenar por" segue
          ligado a ele (leitor de tela e testes o acham pelo nome), só que fora
          da vista.
        */}
          <div className="flex shrink-0 items-center gap-2">
            <label htmlFor="ordem-das-campanhas" className="sr-only">
              {t("Ordenar por")}
            </label>
            <select
              id="ordem-das-campanhas"
              value={criterio}
              onChange={(evento) => trocarCriterio(evento.target.value as CriterioDeOrdenacao)}
              className="h-11 w-full min-w-0 rounded-md border border-border-control bg-surface px-3 text-sm text-text lg:h-[34px] lg:w-auto"
            >
              {/*
              O rótulo diz o que a ordem SIGNIFICA para quem opera, não o nome do
              campo: "mais recentes" é `created_time` desc, e ninguém abre a aba
              pensando em `created_time`.

              As ordens estão em grupos porque o cabeçalho também ordena (#3911,
              item 2): o seletor virou o lugar de ver TODAS as ordens disponíveis,
              e onze opções soltas não se leem. As duas primeiras continuam sendo
              as que a tela já oferecia desde o #3921.
            */}
              <optgroup label={t("Data de criação")}>
                <option value="mais_recentes">{t("Mais recentes")}</option>
                <option value="mais_antigas">{t("Mais antigas")}</option>
              </optgroup>
              <optgroup label={t("Data de início")}>
                <option value="inicio_recente">{t("Início mais recente")}</option>
                <option value="inicio_antiga">{t("Início mais antigo")}</option>
              </optgroup>
              <optgroup label={t("Métricas")}>
                <option value="gasto_maior">{t("Maior gasto")}</option>
                <option value="gasto_menor">{t("Menor gasto")}</option>
                <option value="resultado_maior">{t("Mais resultados")}</option>
                <option value="resultado_menor">{t("Menos resultados")}</option>
                <option value="custo_menor">{t("Menor custo por resultado")}</option>
                <option value="custo_maior">{t("Maior custo por resultado")}</option>
              </optgroup>
              <optgroup label={t("Status")}>
                <option value="status">{t("Ativas primeiro")}</option>
              </optgroup>
            </select>
          </div>
        </>
      }
    >
      {/*
        O scroll horizontal mora AQUI, num contêiner próprio — nunca no `<body>`.
        São 16 colunas; em telas estreitas a tabela rola dentro do próprio quadro e
        a página segue parada, que é o combinado do produto para conteúdo largo.
      */}
      {linhasVisiveis.length === 0 ? (
        /*
          O filtro esvaziou a tabela, mas a conta TEM campanhas no período: a
          frase diz isso, para ninguém confundir com conta vazia — e os controles
          seguem acima, para desmarcar a caixa ali mesmo.
        */
        <p className="rounded-md border border-border p-4 text-sm text-text-muted">
          {t("Nenhuma campanha ativa neste período.")}
        </p>
      ) : (
        <div className="overflow-x-auto rounded-md border border-border bg-surface">
          <Table className={CARTAO_NO_CELULAR}>
            <TableHeader>
              <TableRow>
                <TableHead className="sticky left-0 z-10 bg-surface">{t("Campanha")}</TableHead>
                <TableHead>{t("Status")}</TableHead>
                <TableHead>{t("Veiculação")}</TableHead>
                <CabecalhoOrdenavel
                  rotulo={t("Início")}
                  coluna="inicio"
                  criterio={criterio}
                  aoOrdenar={ordenarPorColuna}
                />
                <CabecalhoOrdenavel
                  rotulo={t("Resultado")}
                  coluna="resultado"
                  criterio={criterio}
                  aoOrdenar={ordenarPorColuna}
                  className="text-right"
                />
                <CabecalhoOrdenavel
                  rotulo={t("Custo por Resultado")}
                  coluna="custo"
                  criterio={criterio}
                  aoOrdenar={ordenarPorColuna}
                  className="text-right"
                />
                <CabecalhoOrdenavel
                  rotulo={t("Valor Gasto")}
                  coluna="gasto"
                  criterio={criterio}
                  aoOrdenar={ordenarPorColuna}
                  className="text-right"
                />
                <TableHead className="text-right">{t("Impressões")}</TableHead>
                <TableHead className="text-right">{t("Alcance")}</TableHead>
                <TableHead className="text-right">{t("CPM")}</TableHead>
                <TableHead className="text-right">{t("CTR")}</TableHead>
                {/*
                Coluna nova, logo depois do CTR — e a ÚNICA das duas derivadas que
                fica sem o numerador escrito no rótulo. Não é inconsistência: o
                Hook Rate precisa avisar que o numerador dele diverge do de
                mercado (3s → total de reproduções); aqui numerador e denominador
                são exatamente os do Gerenciador de Anúncios, então a fórmula só
                precisa estar a um hover de distância e o rótulo curto mantém a
                coluna da largura das vizinhas.

                Fica visível mesmo quando nenhuma linha tem valor (conta só com
                campanha de mensagem): coluna que aparece e some conforme o
                período faz a tabela pular, e "—" já diz o que precisa dizer.
              */}
                <TableHead
                  className="text-right"
                  title={t("Visualizações da página ÷ cliques no link")}
                >
                  {t("Connect rate")}
                </TableHead>
                <TableHead className="text-right">{t("Frequência")}</TableHead>
                <TableHead className="text-right">{t("CPC")}</TableHead>
                {/*
                O rótulo diz o numerador de propósito. O Hook Rate de mercado usa
                reproduções de 3 segundos, e esse campo FOI REMOVIDO da v22.0 —
                sobrou o total de reproduções, que dá um número maior. Uma coluna
                "Hook Rate" pelada não bateria com o Gerenciador e não explicaria
                por quê; com o numerador escrito, bate a conta na hora.
              */}
                <TableHead className="text-right" title={t("Reproduções de vídeo ÷ impressões")}>
                  {t("Hook Rate")}
                  <span className="ml-1 font-normal text-muted-foreground">
                    {t("(reproduções)")}
                  </span>
                </TableHead>
                <TableHead className="text-right">{t("ThruPlays")}</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {linhasDaPagina.map((linha) => {
                const rotulo = rotuloDoIndicador(linha.resultado.indicador);
                return (
                  <TableRow key={linha.campanhaId}>
                    <TableCell className="bg-surface font-medium max-lg:bg-transparent lg:sticky lg:left-0 lg:z-10 lg:max-w-[22rem]">
                      <span className="block lg:max-w-[22rem] lg:truncate" title={linha.nome}>
                        {linha.nome}
                      </span>
                    </TableCell>
                    <TableCell data-l={t("Status")}>{estado(linha.status)}</TableCell>
                    <TableCell data-l={t("Veiculação")}>{estado(linha.veiculacao)}</TableCell>
                    <TableCell data-l={t("Início")} className="whitespace-nowrap">
                      {inicio(linha.iniciadaEm)}
                    </TableCell>
                    <TableCell data-l={t("Resultado")} className="text-right">
                      <span>
                        <Numero valor={linha.resultado.valor} />
                        {/*
                        O rótulo do indicador viaja com o número. "15" sozinho não
                        diz se são conversas, cadastros ou compras — e a tabela
                        mistura objetivos, então a mesma coluna significa coisas
                        diferentes em linhas vizinhas.
                      */}
                        {rotulo && (
                          <span className="block text-xs font-normal text-text-subtle max-lg:ml-1 max-lg:inline">
                            {t(rotulo)}
                          </span>
                        )}
                      </span>
                    </TableCell>
                    <TableCell data-l={t("Custo por Resultado")} className="text-right">
                      {dinheiro(linha.resultado.custoPorResultado)}
                    </TableCell>
                    <TableCell data-l={t("Valor Gasto")} className="text-right">
                      {dinheiro(linha.gasto)}
                    </TableCell>
                    <TableCell data-l={t("Impressões")} className="text-right">
                      <Numero valor={linha.impressoes} />
                    </TableCell>
                    <TableCell data-l={t("Alcance")} className="text-right">
                      <Numero valor={linha.alcance} />
                    </TableCell>
                    <TableCell data-l={t("CPM")} className="text-right">
                      {dinheiro(linha.cpm)}
                    </TableCell>
                    <TableCell data-l={t("CTR")} className="text-right">
                      <Percentual valor={linha.ctr} />
                    </TableCell>
                    <TableCell data-l={t("Connect rate")} className="text-right">
                      <Percentual valor={linha.connectRate} titulo={ressalvaDoConnectRate} />
                    </TableCell>
                    <TableCell data-l={t("Frequência")} className="text-right">
                      <Numero valor={linha.frequencia} casas={2} />
                    </TableCell>
                    <TableCell data-l={t("CPC")} className="text-right">
                      {dinheiro(linha.cpc)}
                    </TableCell>
                    <TableCell
                      data-l={`${t("Hook Rate")} ${t("(reproduções)")}`}
                      className="text-right"
                    >
                      <Percentual valor={linha.hookRate} />
                    </TableCell>
                    <TableCell data-l={t("ThruPlays")} className="text-right">
                      <Numero valor={linha.thruPlays} />
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        </div>
      )}
      {linhasVisiveis.length > 0 && (
        <div className="space-y-2">
          <p className="text-xs text-text-muted">
            {t("A paginação considera as campanhas carregadas.")}
          </p>
          <Paginacao
            pagina={paginaAtual}
            totalDePaginas={totalDePaginas}
            total={linhasVisiveis.length}
            tamanho={tamanho}
            onPagina={setPagina}
            onTamanho={(n) => {
              setTamanho(n);
              setPagina(1);
            }}
          />
        </div>
      )}
    </CartaoDoPainel>
  );
}
