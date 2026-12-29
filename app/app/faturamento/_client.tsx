"use client";
/**
 * O faturamento na tela.
 *
 * ⚠️ NENHUM NÚMERO É CALCULADO AQUI. Todos vêm prontos de
 * `fn_relatorio_financeiro`, e isso é o desenho: somar na tela o que a API
 * devolve paginado é como um relatório passa a mentir sem ninguém perceber. Esta
 * tela formata e dispõe; ela não faz conta.
 *
 * A única exceção é a porcentagem de cada forma de pagamento sobre o faturado, e
 * ela é uma razão entre dois números que já vieram somados — não uma segunda
 * apuração dos mesmos dados.
 *
 * ⚠️ MOEDAS DIFERENTES NÃO SE SOMAM (#1531). Com lançamentos ou comandas em mais
 * de uma moeda no período, cada moeda ganha o seu bloco — cartões, ticket
 * médio e listas —, com os números que o relatório já devolve separados em
 * `por_moeda`. A ordem dos blocos é a única decisão da tela, e ela não é uma
 * conta: a moeda da organização primeiro, as demais em ordem alfabética.
 */
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Fragment, useState } from "react";

import { showApiError } from "@/components/feedback/ApiErrorToast";
import { Button } from "@/components/ui/button";
import { CabecalhoDaPagina } from "@/components/ui/cabecalho-da-pagina";
import {
  BarrasDeRanking,
  CartaoDeNumero,
  CartaoDoPainel,
  CelulaDoPainel,
  EsqueletoDoPainel,
  FaixaDeNumeros,
  GradeDoPainel,
  SeletorSegmentado,
  corDaSerie,
} from "@/components/painel";
import { Plus } from "@/lib/ui/icons";
import { RankingsDeNegociosGanhos } from "@/components/relatorios/rankings-de-negocios-ganhos";
import { useT } from "@/hooks/i18n/useT";
import { diaDeHojeLocal } from "@/lib/ai/pacing-knobs";
import { apiClient } from "@/lib/api/client";
import { rotuloDoContato, type ContatoNomeavel } from "@/lib/contacts/rotulo-do-contato";
import {
  parametrosDoVinculo,
  somaPorMoedaDaDirecao,
  type FiltroDaUrlDoFaturamento,
} from "@/lib/financeiro/resumo-do-vinculo";
import { formatCents, formatSomaPorMoeda } from "@/lib/money";

import { classeDoNumeroQueCabe } from "./_numero-que-cabe";
import { ListaDeLancamentos, NovoLancamento, type Conta, type Lancamento } from "./_lancamentos";
import { rotuloDoMembro } from "@/lib/users/rotulo-do-atendente";

const CONTATOS_POR_PAGINA = 100;

type Forma = { nome: string; quantidade: number; total_cents: number };
type Profissional = { attendant_user_id: string | null; itens: number; comissao_cents: number };
type Servico = { nome: string; quantidade: number; total_cents: number };
type Cliente = { contact_id: string; comandas: number; total_cents: number };

/** O que o relatório devolve no topo e, com as mesmas chaves, para cada moeda. */
type Totais = {
  entradas_cents: number;
  saidas_cents: number;
  saldo_cents: number;
  comandas_finalizadas: number;
  comandas_estornadas: number;
  faturado_cents: number;
  ticket_medio_cents: number;
  por_forma: Forma[];
  por_profissional: Profissional[];
  por_servico: Servico[];
  por_cliente: Cliente[];
};

type Relatorio = Totais & {
  de: string;
  ate: string;
  por_moeda?: Record<string, Totais>;
};

/** O formato de `/api/v1/team/assignable`: o nome vem em `full_name`. */
type Pessoa = { user_id: string; full_name: string | null };

/**
 * O período padrão do relatório no calendário de quem usa a tela (#2935).
 * `toISOString()` dava o dia UTC: depois das 21h em Brasília o "até" pulava para
 * amanhã e, no último dia do mês, o "dia 1º" saltava para o mês seguinte. O
 * `primeiroDoMes` é derivado do MESMO `hoje` local, então os dois andam juntos.
 */
export const hoje = () => diaDeHojeLocal();
export const primeiroDoMes = () => `${hoje().slice(0, 7)}-01`;

/**
 * Um bloco por moeda, na ordem de `formatSomaPorMoeda` (lib/money.ts): a moeda
 * da organização primeiro, as demais em ordem alfabética do código ISO —
 * determinística, para o bloco não trocar de lugar a cada recarga.
 *
 * Sem `por_moeda` (período vazio, ou o banco ainda sem a migration 0444), um
 * bloco só com os números do topo na moeda da organização. Numa organização em
 * real é a tela de antes; em outra moeda, não.
 *
 * ponytail: nenhuma rota grava `currency` em comanda, lançamento ou recorrência
 * — as linhas nascem 'BRL' pelo default da coluna, a mesma classe de defeito que
 * a 0400 corrigiu para os negócios nascidos da conversa. Até a escrita herdar `organizations.currency`,
 * uma organização em outra moeda vê o período com movimento em R$ e o vazio na
 * moeda dela (e, sem a 0444, os totais em BRL saem com o símbolo dela). Teto
 * conhecido; o upgrade é a escrita herdar a moeda, e este fallback fica certo.
 */
function blocosPorMoeda(r: Relatorio, moedaDaOrg: string): Array<[string, Totais]> {
  const blocos = Object.entries(r.por_moeda ?? {});
  if (blocos.length === 0) return [[moedaDaOrg, r]];
  return blocos.sort(([a], [b]) =>
    a === moedaDaOrg ? -1 : b === moedaDaOrg ? 1 : a.localeCompare(b),
  );
}

type Situacao = "todos" | "vencidos";

export function Faturamento({
  podeLancar,
  moedaDaOrg,
  filtroInicial = { vencidos: false, vinculo: null },
}: {
  podeLancar: boolean;
  moedaDaOrg: string;
  /** O filtro da URL, lido no servidor (`page.tsx`): os links do bloco "Financeiro". */
  filtroInicial?: FiltroDaUrlDoFaturamento;
}) {
  const t = useT();
  const qc = useQueryClient();
  const [lancando, setLancando] = useState(false);
  const [de, setDe] = useState(primeiroDoMes);
  const [ate, setAte] = useState(hoje);
  const [paginaLancamentos, setPaginaLancamentos] = useState(1);
  const [tamanhoLancamentos, setTamanhoLancamentos] = useState(20);
  const [ordemLancamentos, setOrdemLancamentos] = useState<"asc" | "desc">("desc");
  const [situacao, setSituacao] = useState<Situacao>(filtroInicial.vencidos ? "vencidos" : "todos");
  const [vinculo, setVinculo] = useState(filtroInicial.vinculo);
  // Migration 9854: a lista pode mostrar uma moeda só. "" = todas (cada linha
  // continua escrita na sua moeda, e os totais nunca somam moedas).
  const [moedaDaLista, setMoedaDaLista] = useState("");

  // A URL acompanha o filtro (o link continua valendo ao recarregar ou colar),
  // sem navegação: `replaceState` não refaz a página nem as consultas.
  const escreverNaUrl = (proxima: Situacao, proximoVinculo: typeof vinculo) => {
    const partes = [
      proximoVinculo ? parametrosDoVinculo(proximoVinculo) : null,
      proxima === "vencidos" ? "situacao=vencidos" : null,
    ].filter(Boolean);
    window.history.replaceState(null, "", `/app/faturamento${partes.length ? `?${partes.join("&")}` : ""}`);
  };
  const mudarSituacao = (proxima: Situacao) => {
    setSituacao(proxima);
    setPaginaLancamentos(1);
    escreverNaUrl(proxima, vinculo);
  };
  const limparVinculo = () => {
    setVinculo(null);
    setPaginaLancamentos(1);
    escreverNaUrl(situacao, null);
  };

  const relatorio = useQuery({
    queryKey: ["relatorio", "financeiro", de, ate],
    queryFn: async () =>
      (await apiClient.get<{ data: Relatorio }>(`/api/v1/reports/financeiro?de=${de}&ate=${ate}`))
        .data,
  });

  // Os nomes de quem atendeu não vêm do relatório: ele devolve o id, e juntar
  // aqui evita que a função no banco precise conhecer a tabela de equipe.
  const equipe = useQuery({
    queryKey: ["team", "assignable"],
    queryFn: async () => (await apiClient.get<{ data: Pessoa[] }>("/api/v1/team/assignable")).data,
  });

  const nomeDe = (id: string | null) => {
    if (!id) return t("Sem responsável");
    const p = (equipe.data ?? []).find((x) => x.user_id === id);
    return p ? rotuloDoMembro(p, t) : t("Sem responsável");
  };

  const blocos = relatorio.data ? blocosPorMoeda(relatorio.data, moedaDaOrg) : [];
  const idsDosClientes = [
    ...new Set(blocos.flatMap(([, totais]) => totais.por_cliente.map((cliente) => cliente.contact_id))),
  ].sort();
  const contatos = useQuery({
    queryKey: ["contacts", "para-relatorio", idsDosClientes],
    enabled: idsDosClientes.length > 0,
    queryFn: async ({ signal }) => {
      const porId: Record<string, ContatoNomeavel> = {};
      for (let i = 0; i < idsDosClientes.length; i += CONTATOS_POR_PAGINA) {
        const lote = idsDosClientes.slice(i, i + CONTATOS_POR_PAGINA);
        const params = new URLSearchParams({ limit: String(lote.length) });
        for (const id of lote) params.append("id", id);
        const { data } = await apiClient.get<{ data: Array<ContatoNomeavel & { id: string }> }>(
          `/api/v1/contacts?${params}`,
          { signal },
        );
        for (const contato of data) porId[contato.id] = contato;
      }
      return porId;
    },
  });
  const nomeDoContato = (id: string) => rotuloDoContato(contatos.data?.[id], t);

  // "VENCIDOS" NÃO TEM PERÍODO: é todo pendente com vencimento antes de hoje,
  // no fuso da organização (`status=overdue` do GET). Recortar pelo mês
  // esconderia justamente a conta que venceu no mês passado e segue em aberto.
  // O cliente/negócio da URL também não: o link do bloco promete "todos os
  // lançamentos dele", e o período é do relatório, não do vínculo.
  const filtroDaLista = [
    vinculo ? parametrosDoVinculo(vinculo) : null,
    situacao === "vencidos" ? "status=overdue" : null,
    !vinculo && situacao !== "vencidos" ? `de=${de}&ate=${ate}` : null,
    moedaDaLista ? `currency=${moedaDaLista}` : null,
  ]
    .filter(Boolean)
    .join("&");
  const lancamentos = useQuery({
    queryKey: ["lancamentos", filtroDaLista, paginaLancamentos, tamanhoLancamentos, ordemLancamentos],
    queryFn: () => {
      const qs = new URLSearchParams({
        page: String(paginaLancamentos),
        limit: String(tamanhoLancamentos),
        order_dir: ordemLancamentos,
      });
      return apiClient.get<{ data: Lancamento[]; meta?: { total: number } }>(
        `/api/v1/financeiro/lancamentos?${filtroDaLista}${filtroDaLista ? "&" : ""}${qs}`,
      );
    },
  });

  // A lista é paginada; o total dos vencidos por moeda não pode somar só a
  // página à vista. Ele vem de uma leitura própria, SEM `page` (o contrato
  // antigo do GET: os mais recentes até o teto de 500), só com o filtro
  // "Vencidos" ligado, separado em a receber e a pagar.
  const todosOsVencidos = useQuery({
    queryKey: ["lancamentos", "vencidos-soma", filtroDaLista],
    enabled: situacao === "vencidos",
    queryFn: async () =>
      (
        await apiClient.get<{ data: Lancamento[] }>(
          `/api/v1/financeiro/lancamentos?${filtroDaLista}`,
        )
      ).data,
  });
  const linhasDaLista = lancamentos.data?.data ?? [];
  const linhasVencidas = todosOsVencidos.data ?? [];
  const vencidosAReceber = somaPorMoedaDaDirecao(linhasVencidas, "in");
  const vencidosAPagar = somaPorMoedaDaDirecao(linhasVencidas, "out");
  const somaVencida = (mapa: Map<string, number>) =>
    mapa.size === 0 ? formatCents(0, moedaDaOrg) : formatSomaPorMoeda(mapa, formatCents, { primeira: moedaDaOrg });
  const tituloDaLista =
    situacao === "vencidos"
      ? vinculo
        ? "contact_id" in vinculo
          ? t("Lançamentos vencidos do cliente")
          : t("Lançamentos vencidos do negócio")
        : t("Lançamentos vencidos")
      : vinculo
        ? "contact_id" in vinculo
          ? t("Lançamentos do cliente")
          : t("Lançamentos do negócio")
        : undefined;
  // Sem `meta` (resposta de quem não pagina), o total é o que veio: a tela não
  // derruba o faturamento inteiro por causa do rodapé.
  const totalLancamentos =
    lancamentos.data?.meta?.total ?? lancamentos.data?.data?.length ?? 0;
  const paginasLancamentos = Math.max(1, Math.ceil(totalLancamentos / tamanhoLancamentos));
  if (lancamentos.data && paginaLancamentos > paginasLancamentos) {
    setPaginaLancamentos(paginasLancamentos);
  }

  const contas = useQuery({
    queryKey: ["financeiro", "catalogo", "contas"],
    queryFn: async () =>
      (await apiClient.get<{ data: Conta[] }>("/api/v1/financeiro/catalogo/contas")).data,
  });

  // As moedas que esta empresa usa: as das contas e as do período. O filtro de
  // moeda só aparece quando há mais de uma — numa empresa só em reais a tela
  // fica como era.
  const moedasConhecidas = [
    ...new Set([
      ...(contas.data ?? []).map((c) => c.currency).filter((m): m is string => Boolean(m)),
      ...blocos.map(([m]) => m),
      ...linhasDaLista.map((l) => l.currency),
    ]),
  ].sort((a, b) => (a === moedaDaOrg ? -1 : b === moedaDaOrg ? 1 : a.localeCompare(b)));

  // O RELATÓRIO ENTRA NA INVALIDAÇÃO junto com a lista, e não só ela: lançar uma
  // saída muda o saldo do período, e deixar o cartão com o número velho seria a
  // tela se contradizendo a três centímetros de distância.
  const recarregar = () => {
    void qc.invalidateQueries({ queryKey: ["lancamentos"] });
    void qc.invalidateQueries({ queryKey: ["relatorio", "financeiro"] });
  };

  const criar = useMutation({
    mutationFn: (corpo: Record<string, unknown>) =>
      apiClient.post("/api/v1/financeiro/lancamentos", corpo),
    onSuccess: recarregar,
    onError: showApiError,
  });

  const pagar = useMutation({
    mutationFn: (id: string) =>
      apiClient.patch(`/api/v1/financeiro/lancamentos/${id}`, { pay: true }),
    onSuccess: recarregar,
    onError: showApiError,
  });

  const remover = useMutation({
    mutationFn: (id: string) => apiClient.delete(`/api/v1/financeiro/lancamentos/${id}`),
    onSuccess: recarregar,
    onError: showApiError,
  });

  const variasMoedas = blocos.length > 1;

  // "Lançar" mora em dois lugares, como no protótipo: no fim do cartão do
  // filtro (o principal, com o `data-testid` de sempre) e, pequeno, no
  // cabeçalho dos lançamentos. Os dois abrem o mesmo "Novo lançamento".
  const botaoLancar = (pequeno: boolean, testId?: string) =>
    podeLancar ? (
      <Button
        size={pequeno ? "sm" : undefined}
        variant={pequeno ? "secondary" : undefined}
        onClick={() => setLancando(true)}
        data-testid={testId}
      >
        <Plus aria-hidden />
        {t("Lançar")}
      </Button>
    ) : undefined;

  const campoDeData =
    "h-11 w-full min-w-0 rounded-sm border border-border-control bg-surface px-3 text-sm font-normal text-text lg:h-[38px] lg:w-auto";
  const rotuloDeData = "grid min-w-0 gap-1 text-xs font-semibold text-text-muted";

  // Painel do protótipo (`dashboards/faturamento.html`): título, o cartão do
  // filtro (De, Até e o "Lançar" no fim), os cinco números com o Faturado em
  // destaque, "Entrou, saiu e saldo" ao lado dos serviços, as outras três
  // listas em três colunas, os lançamentos do período e, por último, os leads
  // ganhos. Com várias moedas, cada moeda repete os números e as listas.
  return (
    <div className="flex flex-col gap-4 lg:gap-5">
      <CabecalhoDaPagina
        titulo={t("Faturamento")}
        sub={t("Quanto entrou, de que forma, e quanto cada pessoa tem a receber.")}
      />
      <CartaoDoPainel className="lg:py-3">
        <form
          className="grid grid-cols-2 items-end gap-2 lg:flex lg:flex-wrap"
          onSubmit={(e) => e.preventDefault()}
        >
          <label className={rotuloDeData}>
            {t("De")}
            <input
              type="date"
              value={de}
              data-testid="periodo-de"
              onChange={(e) => {
                setDe(e.target.value);
                setPaginaLancamentos(1);
              }}
              className={campoDeData}
            />
          </label>
          <label className={rotuloDeData}>
            {t("Até")}
            <input
              type="date"
              value={ate}
              data-testid="periodo-ate"
              onChange={(e) => {
                setAte(e.target.value);
                setPaginaLancamentos(1);
              }}
              className={campoDeData}
            />
          </label>
          <div className="col-span-2 grid min-w-0 gap-1 text-xs font-semibold text-text-muted lg:col-span-1">
            <span aria-hidden>{t("Situação")}</span>
            <SeletorSegmentado<Situacao>
              rotulo={t("Situação")}
              testId="filtro-situacao"
              valor={situacao}
              aoMudar={mudarSituacao}
              className="w-full lg:w-auto"
              opcoes={[
                { valor: "todos", rotulo: t("Todos"), testId: "filtro-todos" },
                { valor: "vencidos", rotulo: t("Vencidos"), testId: "filtro-vencidos" },
              ]}
            />
          </div>
          {moedasConhecidas.length > 1 || moedaDaLista ? (
            <label className={rotuloDeData}>
              {t("Moeda")}
              <select
                value={moedaDaLista}
                data-testid="filtro-moeda"
                onChange={(e) => setMoedaDaLista(e.target.value)}
                className={campoDeData}
              >
                <option value="">{t("Todas")}</option>
                {moedasConhecidas.map((m) => (
                  <option key={m} value={m}>
                    {m}
                  </option>
                ))}
              </select>
            </label>
          ) : null}
          {podeLancar ? (
            <div className="col-span-2 flex gap-2 lg:ml-auto max-lg:[&>*]:flex-1">
              {botaoLancar(false, "abrir-lancamento")}
            </div>
          ) : null}
        </form>
        {vinculo ? (
          <p className="mt-2 flex flex-wrap items-center gap-x-2 text-sm text-text-muted" data-testid="filtro-do-vinculo">
            {"contact_id" in vinculo
              ? t("Mostrando os lançamentos de um cliente.")
              : t("Mostrando os lançamentos de um negócio.")}
            <Button size="sm" variant="ghost" onClick={limparVinculo} data-testid="limpar-filtro-do-vinculo">
              {t("Limpar filtro")}
            </Button>
          </p>
        ) : null}
      </CartaoDoPainel>

      {relatorio.isError ? (
        <p className="text-sm text-destructive">{t("Não foi possível carregar o período.")}</p>
      ) : null}

      {variasMoedas ? (
        <p className="text-sm text-text-muted">
          {t("Moedas diferentes não se somam: cada uma tem o seu bloco.")}
        </p>
      ) : null}

      {relatorio.isLoading ? <EsqueletoDoPainel forma="numeros" quantidade={5} /> : null}

      {/*
        Com UMA moeda o bloco entra sem moldura nem título: a tela fica
        exatamente como era. A moldura só aparece quando há o que separar.
      */}
      {blocos.map(([moeda, totais], i) => {
        const bloco = (
          <BlocoDaMoeda
            moeda={moeda}
            totais={totais}
            comAviso={i === 0}
            nomeDe={nomeDe}
            nomeDoContato={nomeDoContato}
          />
        );
        return variasMoedas ? (
          <section key={moeda} data-testid={`bloco-${moeda}`} className="flex flex-col gap-4">
            <h2 className="font-display text-base font-[650]">{moeda}</h2>
            {bloco}
          </section>
        ) : (
          <Fragment key={moeda}>{bloco}</Fragment>
        );
      })}

      {situacao === "vencidos" ? (
        <FaixaDeNumeros colunas={2} rotulo={t("Vencidos")}>
          <CartaoDeNumero
            testId="numero-vencidos-a-receber"
            rotulo={t("Vencidos a receber")}
            valor={somaVencida(vencidosAReceber)}
            carregando={todosOsVencidos.isLoading}
          />
          <CartaoDeNumero
            testId="numero-vencidos-a-pagar"
            rotulo={t("Vencidos a pagar")}
            valor={somaVencida(vencidosAPagar)}
            carregando={todosOsVencidos.isLoading}
          />
        </FaixaDeNumeros>
      ) : null}

      <ListaDeLancamentos
        lancamentos={linhasDaLista}
        pagina={paginaLancamentos}
        tamanho={tamanhoLancamentos}
        total={totalLancamentos}
        carregando={lancamentos.isLoading}
        erro={lancamentos.isError}
        tentarNovamente={() => void lancamentos.refetch()}
        ordem={ordemLancamentos}
        onPagina={setPaginaLancamentos}
        onTamanho={(n) => {
          setTamanhoLancamentos(n);
          setPaginaLancamentos(1);
        }}
        onOrdenar={() => {
          setOrdemLancamentos((v) => (v === "asc" ? "desc" : "asc"));
          setPaginaLancamentos(1);
        }}
        contas={contas.data ?? []}
        podeLancar={podeLancar}
        titulo={tituloDaLista}
        textoVazio={situacao === "vencidos" ? t("Nenhum lançamento vencido.") : tituloDaLista ? t("Nenhum lançamento.") : undefined}
        vencidos={situacao === "vencidos"}
        ferramentas={botaoLancar(true)}
        onPagar={(id) => pagar.mutate(id)}
        onRemover={(id) => remover.mutate(id)}
      />

      {/*
        Etiquetas que mais vendem e clientes que mais compram (#4280): o MESMO
        período dos campos acima — o bloco não tem seletor próprio. Fica fora
        dos blocos por moeda porque soma negócios ganhos na moeda da
        organização, e não comandas; ele mesmo declara o que deixou de fora.
      */}
      <RankingsDeNegociosGanhos de={de} ate={ate} />

      {podeLancar ? (
        <NovoLancamento
          aberto={lancando}
          onAbertoChange={setLancando}
          contas={contas.data ?? []}
          // A moeda da organização é a régua do valor digitado (#3367) — mesma
          // moeda que ordena os blocos acima. A `currency` gravada na linha ainda
          // nasce no padrão do banco, BRL (ver #3379).
          moeda={moedaDaOrg}
          // Com o Faturamento filtrado por um cliente/negócio, o lançamento
          // nasce DELE — senão some da lista que a tela está mostrando.
          vinculo={vinculo}
          onCriar={(corpo) => criar.mutateAsync(corpo)}
        />
      ) : null}
    </div>
  );
}

/**
 * Os números de UMA moeda: cartões, "Entrou, saiu e saldo" e as quatro listas.
 *
 * ⚠️ Todo valor aqui é da moeda do bloco, inclusive a porcentagem de cada forma
 * de pagamento, que é sobre o faturado DESTA moeda. Dividir o real pelo
 * faturado das duas moedas juntas seria a soma entre moedas voltando por
 * outra porta.
 */
function BlocoDaMoeda({
  moeda,
  totais,
  comAviso,
  nomeDe,
  nomeDoContato,
}: {
  moeda: string;
  totais: Totais;
  comAviso: boolean;
  nomeDe: (id: string | null) => string;
  nomeDoContato: (id: string) => string;
}) {
  const t = useT();
  const dinheiro = (centavos: number) => formatCents(centavos, moeda);
  const fatia = (centavos: number) =>
    totais.faturado_cents > 0 ? `${Math.round((centavos / totais.faturado_cents) * 100)}%` : "—";

  /**
   * O nome da linha leva a dica com a quantidade (e a fatia): o desenho mostra
   * o valor, e o número que já estava na linha continua a um passar de mouse.
   */
  const nomeComDica = (nome: string, dica: string) => <span title={dica}>{nome}</span>;

  return (
    <>
      <FaixaDeNumeros colunas={5} rotulo={t("Faturamento")}>
        <CartaoDeNumero
          testId="numero-faturado"
          destaque
          className={classeDoNumeroQueCabe(dinheiro(totais.faturado_cents), true)}
          rotulo={t("Faturado")}
          valor={dinheiro(totais.faturado_cents)}
          nota={
            <span data-testid="resumo-de-comandas">
              {totais.comandas_finalizadas} {t("comanda(s) finalizada(s)")}
              {totais.comandas_estornadas > 0
                ? ` · ${totais.comandas_estornadas} ${t("estornada(s)")}`
                : ""}
            </span>
          }
        />
        <CartaoDeNumero testId="numero-entrou" className={classeDoNumeroQueCabe(dinheiro(totais.entradas_cents))} rotulo={t("Entrou")} valor={dinheiro(totais.entradas_cents)} />
        <CartaoDeNumero testId="numero-saiu" className={classeDoNumeroQueCabe(dinheiro(totais.saidas_cents))} rotulo={t("Saiu")} valor={dinheiro(totais.saidas_cents)} />
        <CartaoDeNumero testId="numero-saldo" className={classeDoNumeroQueCabe(dinheiro(totais.saldo_cents))} rotulo={t("Saldo")} valor={dinheiro(totais.saldo_cents)} />
        <CartaoDeNumero
          testId="numero-ticket-medio"
          className={classeDoNumeroQueCabe(dinheiro(totais.ticket_medio_cents))}
          rotulo={t("Ticket médio")}
          valor={dinheiro(totais.ticket_medio_cents)}
        />
      </FaixaDeNumeros>

      <GradeDoPainel>
        <CelulaDoPainel colunas={5}>
          {/*
            ⚠️ O FATURADO E O QUE ENTROU PODEM DIFERIR, e isso não é defeito: uma
            comanda fechada hoje pode ter lançamento com data de amanhã, e um
            lançamento manual (aluguel, material) não veio de comanda nenhuma.
            Comparar os dois é erro de leitura, e o aviso (o rodapé do cartão)
            existe para que ninguém passe a tarde procurando a diferença. Com
            várias moedas, ele entra só no primeiro bloco: repetido em cada um,
            viraria ruído que ninguém lê.
          */}
          <CartaoDoPainel
            titulo={t("Entrou, saiu e saldo")}
            subtitulo={t("Os três cartões acima lado a lado, na mesma escala.")}
            rodape={
              comAviso
                ? t(
                    "O faturado soma comandas; o que entrou soma lançamentos pagos. Os dois não precisam bater.",
                  )
                : undefined
            }
            data-testid="entrou-saiu-saldo"
          >
            <BarrasDeRanking
              rotulo={t("Entrou, saiu e saldo")}
              linhas={[
                {
                  chave: "entrou",
                  rotulo: t("Entrou"),
                  valor: totais.entradas_cents,
                  exibicao: dinheiro(totais.entradas_cents),
                  cor: corDaSerie(0),
                },
                {
                  chave: "saiu",
                  rotulo: t("Saiu"),
                  valor: totais.saidas_cents,
                  exibicao: dinheiro(totais.saidas_cents),
                  cor: corDaSerie(2),
                },
                {
                  chave: "saldo",
                  rotulo: t("Saldo"),
                  valor: totais.saldo_cents,
                  exibicao: dinheiro(totais.saldo_cents),
                  cor: "var(--color-primary)",
                },
              ]}
            />
          </CartaoDoPainel>
        </CelulaDoPainel>

        <CelulaDoPainel colunas={7}>
          <CartaoDoPainel titulo={t("Serviços que mais faturaram")}>
            <BarrasDeRanking
              rotulo={t("Serviços que mais faturaram")}
              textoVazio={t("Nenhum item no período.")}
              linhas={totais.por_servico.map((sv) => ({
                chave: sv.nome,
                rotulo: nomeComDica(sv.nome, String(sv.quantidade)),
                valor: sv.total_cents,
                exibicao: dinheiro(sv.total_cents),
              }))}
            />
          </CartaoDoPainel>
        </CelulaDoPainel>
      </GradeDoPainel>

      <GradeDoPainel>
        <CelulaDoPainel colunas={4}>
          <CartaoDoPainel titulo={t("Por forma de pagamento")}>
            <BarrasDeRanking
              rotulo={t("Por forma de pagamento")}
              textoVazio={t("Nenhuma comanda no período.")}
              linhas={totais.por_forma.map((f) => ({
                chave: f.nome,
                rotulo: nomeComDica(f.nome, `${f.quantidade} · ${fatia(f.total_cents)}`),
                valor: f.total_cents,
                exibicao: dinheiro(f.total_cents),
                depois: `· ${fatia(f.total_cents)}`,
              }))}
            />
          </CartaoDoPainel>
        </CelulaDoPainel>

        <CelulaDoPainel colunas={4}>
          <CartaoDoPainel titulo={t("Comissão por pessoa")}>
            <BarrasDeRanking
              rotulo={t("Comissão por pessoa")}
              textoVazio={t("Nenhuma comissão no período.")}
              cor={corDaSerie(1)}
              linhas={totais.por_profissional.map((p) => ({
                chave: p.attendant_user_id ?? "sem",
                rotulo: nomeComDica(nomeDe(p.attendant_user_id), String(p.itens)),
                valor: p.comissao_cents,
                exibicao: dinheiro(p.comissao_cents),
              }))}
            />
          </CartaoDoPainel>
        </CelulaDoPainel>

        <CelulaDoPainel colunas={4}>
          <CartaoDoPainel titulo={t("Clientes que mais gastaram")}>
            <BarrasDeRanking
              rotulo={t("Clientes que mais gastaram")}
              textoVazio={t("Nenhum cliente no período.")}
              linhas={totais.por_cliente.map((c) => ({
                chave: c.contact_id,
                rotulo: nomeComDica(nomeDoContato(c.contact_id), String(c.comandas)),
                valor: c.total_cents,
                exibicao: dinheiro(c.total_cents),
              }))}
            />
          </CartaoDoPainel>
        </CelulaDoPainel>
      </GradeDoPainel>
    </>
  );
}
