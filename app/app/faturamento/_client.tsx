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
import { Plus } from "@/lib/ui/icons";
import { RankingsDeNegociosGanhos } from "@/components/relatorios/rankings-de-negocios-ganhos";
import { useT } from "@/hooks/i18n/useT";
import { diaDeHojeLocal } from "@/lib/ai/pacing-knobs";
import { apiClient } from "@/lib/api/client";
import { rotuloDoContato, type ContatoNomeavel } from "@/lib/contacts/rotulo-do-contato";
import { formatCents } from "@/lib/money";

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

export function Faturamento({
  podeLancar,
  moedaDaOrg,
}: {
  podeLancar: boolean;
  moedaDaOrg: string;
}) {
  const t = useT();
  const qc = useQueryClient();
  const [lancando, setLancando] = useState(false);
  const [de, setDe] = useState(primeiroDoMes);
  const [ate, setAte] = useState(hoje);

  const relatorio = useQuery({
    queryKey: ["relatorio", "financeiro", de, ate],
    queryFn: async () =>
      (
        await apiClient.get<{ data: Relatorio }>(
          `/api/v1/reports/financeiro?de=${de}&ate=${ate}`,
        )
      ).data,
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

  const lancamentos = useQuery({
    queryKey: ["lancamentos", de, ate],
    queryFn: async () =>
      (
        await apiClient.get<{ data: Lancamento[] }>(
          `/api/v1/financeiro/lancamentos?de=${de}&ate=${ate}`,
        )
      ).data,
  });

  const contas = useQuery({
    queryKey: ["financeiro", "catalogo", "contas"],
    queryFn: async () =>
      (await apiClient.get<{ data: Conta[] }>("/api/v1/financeiro/catalogo/contas")).data,
  });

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

  // Desenho do protótipo (`#/faturamento`): título com o "Lançar" no
  // cabeçalho, De/Até, os cinco números, os quatro rankings em grade de 2, os
  // lançamentos do período e, por último, os leads ganhos.
  return (
    <div className="flex flex-col gap-4">
      <CabecalhoDaPagina
        titulo={t("Faturamento")}
        sub={t("Quanto entrou, de que forma, e quanto cada pessoa tem a receber.")}
        acoes={podeLancar ? (
          <Button onClick={() => setLancando(true)} data-testid="abrir-lancamento">
            <Plus aria-hidden />
            {t("Lançar")}
          </Button>
        ) : undefined}
      />
      <form className="flex flex-wrap items-end gap-2">
        <label className="flex flex-col gap-1.5 text-sm font-semibold text-text">
          {t("De")}
          <input
            type="date"
            value={de}
            data-testid="periodo-de"
            onChange={(e) => setDe(e.target.value)}
            className="h-10 rounded-sm border border-border-control bg-surface px-3 text-sm font-normal text-text"
          />
        </label>
        <label className="flex flex-col gap-1.5 text-sm font-semibold text-text">
          {t("Até")}
          <input
            type="date"
            value={ate}
            data-testid="periodo-ate"
            onChange={(e) => setAte(e.target.value)}
            className="h-10 rounded-sm border border-border-control bg-surface px-3 text-sm font-normal text-text"
          />
        </label>
      </form>

      {relatorio.isError ? (
        <p className="text-sm text-destructive">{t("Não foi possível carregar o período.")}</p>
      ) : null}

      {variasMoedas ? (
        <p className="text-sm text-text-muted">
          {t("Moedas diferentes não se somam: cada uma tem o seu bloco.")}
        </p>
      ) : null}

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
            <h2 className="text-base font-semibold">{moeda}</h2>
            {bloco}
          </section>
        ) : (
          <Fragment key={moeda}>{bloco}</Fragment>
        );
      })}

      {/*
        Etiquetas que mais vendem e clientes que mais compram (#4280): o MESMO
        período dos campos acima — o bloco não tem seletor próprio. Fica fora
        dos blocos por moeda porque soma negócios ganhos na moeda da
        organização, e não comandas; ele mesmo declara o que deixou de fora.
      */}
      <ListaDeLancamentos
        lancamentos={lancamentos.data ?? []}
        podeLancar={podeLancar}
        onPagar={(id) => pagar.mutate(id)}
        onRemover={(id) => remover.mutate(id)}
      />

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
          onCriar={(corpo) => criar.mutate(corpo)}
        />
      ) : null}
    </div>
  );
}

/**
 * Os números de UMA moeda: cartões, resumo e as quatro listas.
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
  const maior = (valores: number[]) => Math.max(0, ...valores);
  const formaMax = maior(totais.por_forma.map((f) => f.total_cents));
  const comissaoMax = maior(totais.por_profissional.map((p) => p.comissao_cents));
  const servicoMax = maior(totais.por_servico.map((sv) => sv.total_cents));
  const clienteMax = maior(totais.por_cliente.map((c) => c.total_cents));
  return (
    <>
      {/*
        `.stats--auto` do protótipo: Faturado (com o resumo das comandas
        embaixo), Entrou, Saiu, Saldo e Ticket médio, em colunas de 150px.
      */}
      <div className="grid grid-cols-[repeat(auto-fill,minmax(min(172px,100%),172px))] gap-4">
        <Cartao
          titulo={t("Faturado")}
          valor={formatCents(totais.faturado_cents, moeda)}
          detalhe={
            <span data-testid="resumo-de-comandas">
              {totais.comandas_finalizadas} {t("comanda(s) finalizada(s)")}
              {totais.comandas_estornadas > 0
                ? ` · ${totais.comandas_estornadas} ${t("estornada(s)")}`
                : ""}
            </span>
          }
        />
        <Cartao titulo={t("Entrou")} valor={formatCents(totais.entradas_cents, moeda)} />
        <Cartao titulo={t("Saiu")} valor={formatCents(totais.saidas_cents, moeda)} />
        <Cartao titulo={t("Saldo")} valor={formatCents(totais.saldo_cents, moeda)} />
        <Cartao titulo={t("Ticket médio")} valor={formatCents(totais.ticket_medio_cents, moeda)} />
      </div>

      {/*
        ⚠️ O FATURADO E O QUE ENTROU PODEM DIFERIR, e isso não é defeito: uma
        comanda fechada hoje pode ter lançamento com data de amanhã, e um
        lançamento manual (aluguel, material) não veio de comanda nenhuma.
        Comparar os dois é erro de leitura, e o aviso existe para que ninguém
        passe a tarde procurando a diferença. Com várias moedas, ele entra só no
        primeiro bloco: repetido em cada um, viraria ruído que ninguém lê.
      */}
      {comAviso ? (
        <p className="text-sm text-text-muted">
          {t(
            "O faturado soma comandas; o que entrou soma lançamentos pagos. Os dois não precisam bater.",
          )}
        </p>
      ) : null}

      {/*
        Os quatro rankings em grade de 2, na ordem do protótipo (forma de
        pagamento, comissão, serviços, clientes), cada linha com a barra
        proporcional ao maior valor da lista. A barra só redesenha o número que
        já estava na linha; a quantidade e a fatia continuam no fim dela.
      */}
      <div className="grid gap-4 lg:grid-cols-2">
        <Tabela titulo={t("Por forma de pagamento")} vazio={t("Nenhuma comanda no período.")}>
          {totais.por_forma.map((f) => (
            <Linha
              key={f.nome}
              nome={f.nome}
              detalhe={`${f.quantidade} · ${
                totais.faturado_cents > 0
                  ? `${Math.round((f.total_cents / totais.faturado_cents) * 100)}%`
                  : "—"
              }`}
              valor={f.total_cents}
              maior={formaMax}
              moeda={moeda}
            />
          ))}
        </Tabela>

        <Tabela titulo={t("Comissão por pessoa")} vazio={t("Nenhuma comissão no período.")}>
          {totais.por_profissional.map((p) => (
            <Linha
              key={p.attendant_user_id ?? "sem"}
              nome={nomeDe(p.attendant_user_id)}
              detalhe={String(p.itens)}
              valor={p.comissao_cents}
              maior={comissaoMax}
              moeda={moeda}
            />
          ))}
        </Tabela>

        <Tabela titulo={t("Serviços que mais faturaram")} vazio={t("Nenhum item no período.")}>
          {totais.por_servico.map((sv) => (
            <Linha
              key={sv.nome}
              nome={sv.nome}
              detalhe={String(sv.quantidade)}
              valor={sv.total_cents}
              maior={servicoMax}
              moeda={moeda}
            />
          ))}
        </Tabela>

        <Tabela titulo={t("Clientes que mais gastaram")} vazio={t("Nenhum cliente no período.")}>
          {totais.por_cliente.map((c) => (
            <Linha
              key={c.contact_id}
              nome={nomeDoContato(c.contact_id)}
              detalhe={String(c.comandas)}
              valor={c.total_cents}
              maior={clienteMax}
              moeda={moeda}
            />
          ))}
        </Tabela>
      </div>
    </>
  );
}

/**
 * Uma linha de ranking no `.bars` do protótipo: nome, barra e valor. A
 * quantidade (e a fatia) que o protótipo não mostra fica na dica da linha.
 */
function Linha({
  nome,
  detalhe,
  valor,
  maior,
  moeda,
}: {
  nome: string;
  detalhe: string;
  valor: number;
  maior: number;
  moeda: string;
}) {
  const largura = maior > 0 ? Math.max(2, Math.round((Math.max(0, valor) / maior) * 100)) : 0;
  return (
    <li
      title={detalhe}
      className="grid grid-cols-[minmax(90px,30%)_1fr_auto] items-center gap-2.5 text-sm"
    >
      <span className="truncate text-text-muted">{nome}</span>
      <span aria-hidden className="block h-2.5 overflow-hidden rounded-full bg-surface-elevated">
        <span className="block h-full rounded-full bg-cta" style={{ width: `${largura}%` }} />
      </span>
      <b className="font-semibold tabular-nums">{formatCents(valor, moeda)}</b>
    </li>
  );
}

function Cartao({ titulo, valor, detalhe }: { titulo: string; valor: string; detalhe?: React.ReactNode }) {
  return (
    <div className="grid content-start gap-1 rounded-md border border-border bg-surface px-4 py-3.5">
      <span className="text-xs font-medium text-text-subtle">{titulo}</span>
      <b className="font-display text-2xl leading-[1.05] font-semibold tracking-tight tabular-nums lg:text-3xl">
        {valor}
      </b>
      {detalhe ? <em className="text-xs font-semibold not-italic text-text-subtle">{detalhe}</em> : null}
    </div>
  );
}

function Tabela({
  titulo,
  vazio,
  children,
}: {
  titulo: string;
  vazio: string;
  children: React.ReactNode;
}) {
  const temLinha = Array.isArray(children) ? children.length > 0 : Boolean(children);
  return (
    <section className="rounded-md border border-border bg-surface p-5">
      <h2 className="mb-4 text-base font-semibold">{titulo}</h2>
      {temLinha ? (
        <ul className="grid gap-2">{children}</ul>
      ) : (
        <p className="text-sm text-text-muted">{vazio}</p>
      )}
    </section>
  );
}
