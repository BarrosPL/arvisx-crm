"use client";
/**
 * FINANCEIRO › AJUSTES (fase 1, protótipo `financeiro/`, tela "Ajustes"; o nome
 * foi decisão do Lucas em 30/12/2026, no lugar de "Cadastros").
 *
 * O catálogo financeiro que morava em Configurações › Financeiro mudou de
 * lugar, e cada lista ganhou endereço próprio (`/app/financeiro/ajustes/<seção>`):
 * contas, formas de pagamento, plano de contas, comissão, recorrências e o
 * cadastro NOVO de fornecedores (migration 9903). Nada sumiu: criar, editar e
 * desativar continuam pelas mesmas rotas (`/api/v1/financeiro/catalogo/<tipo>`),
 * agora num modal pequeno sobre a tela, como no protótipo.
 *
 * "Desativar", nunca "Remover": a linha continua, inativa, porque lançamento
 * antigo aponta para ela.
 */
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import Link from "next/link";
import { useState, type ReactNode } from "react";

import { showApiError } from "@/components/feedback/ApiErrorToast";
import { EsqueletoDoPainel } from "@/components/painel";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { CabecalhoDaPagina } from "@/components/ui/cabecalho-da-pagina";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { useMoedaDaOrgAtiva } from "@/hooks/auth/AuthProvider";
import { useT } from "@/hooks/i18n/useT";
import { apiClient } from "@/lib/api/client";
import { SUBTELAS_DE_AJUSTES, type IdDaSubtelaDeAjustes } from "@/lib/navigation/telas-do-financeiro";
import { MOEDA_PADRAO, MOEDAS_SERVIDAS, formatCents, parseReaisToCents } from "@/lib/money";
import { Info, ListChecks, Plus } from "@/lib/ui/icons";
import { rotuloDoMembro } from "@/lib/users/rotulo-do-atendente";
import { cn } from "@/lib/utils";

import { Girando } from "../_titulos";

type Conta = { id: string; name: string; kind: string; opening_balance_cents: number; currency: string };
type Forma = { id: string; name: string; account_id: string | null };
type Plano = { id: string; name: string; direction: "in" | "out" };
export type Regra = {
  id: string;
  name: string;
  attendant_user_id: string | null;
  event_type_id: string | null;
  percent: number;
};
export type Recorrencia = {
  id: string;
  name: string;
  account_id: string;
  direction: "in" | "out";
  amount_cents: number;
  /** A moeda da própria linha: o valor é escrito nela, nunca numa moeda fixa (#1531). */
  currency: string;
  day_of_month: number;
};
type Fornecedor = {
  id: string;
  name: string;
  document: string | null;
  email: string | null;
  phone: string | null;
  default_account_plan_id: string | null;
  notes: string | null;
};
/** O formato de `/api/v1/team/assignable`: o nome vem em `full_name`. */
type Pessoa = { user_id: string; full_name: string | null };
type Servico = { id: string; name: string };

export const TIPO_DE_CONTA: Record<string, string> = { cash: "Caixa", bank: "Banco", other: "Outra" };

/** Para cada seção: o tipo do catálogo na rota, o botão e a frase do protótipo. */
const SECAO: Record<
  IdDaSubtelaDeAjustes,
  { tipo: string; botao: string; aviso: string; vazio: string }
> = {
  contas: {
    tipo: "contas",
    botao: "Adicionar conta",
    aviso: "Onde o dinheiro fica. A moeda da conta não muda depois de criada.",
    vazio: "Nenhuma conta cadastrada.",
  },
  formas: {
    tipo: "formas_de_pagamento",
    botao: "Adicionar forma",
    aviso: "Como o cliente paga, e em que conta o dinheiro cai.",
    vazio: "Nenhuma forma de pagamento cadastrada.",
  },
  plano: {
    tipo: "planos_de_conta",
    botao: "Adicionar plano",
    aviso: "Como cada lançamento é classificado. Entrada e saída são coisas diferentes.",
    vazio: "Nenhum plano de contas cadastrado.",
  },
  comissao: {
    tipo: "regras_de_comissao",
    botao: "Adicionar regra",
    aviso: "Quanto cada pessoa recebe por atendimento. Sem regra, a comissão é zero.",
    vazio: "Nenhuma regra de comissão. Todo item entra com zero.",
  },
  recorrencias: {
    tipo: "recorrencias",
    botao: "Adicionar",
    aviso: "Aluguel, internet, contador. O sistema abre a conta no dia certo.",
    vazio: "Nenhum lançamento recorrente.",
  },
  fornecedores: {
    tipo: "fornecedores",
    botao: "Adicionar fornecedor",
    aviso:
      "Para quem a empresa paga. É um cadastro do Financeiro, separado dos contatos do CRM: A pagar escolhe o fornecedor daqui.",
    vazio: "Nenhum fornecedor cadastrado.",
  },
};

function useCatalogo<T>(tipo: string, enabled = true) {
  return useQuery({
    enabled,
    queryKey: ["financeiro", "catalogo", tipo],
    queryFn: async () => (await apiClient.get<{ data: T[] }>(`/api/v1/financeiro/catalogo/${tipo}`)).data,
  });
}

const CAMPO = "h-10 w-full rounded-sm border border-border-control bg-surface px-3 text-sm font-normal text-text";
const ROTULO = "flex flex-col gap-1.5 text-sm font-semibold text-text";

/** Um item em edição (com id) ou novo (sem). */
type Edicao<T> = { item: T | null } | null;

export function AjustesDoFinanceiro({
  secao,
  podeEditar,
  comissaoDisponivel = false,
}: {
  secao: IdDaSubtelaDeAjustes;
  podeEditar: boolean;
  /** Regra de comissão é do módulo `comandas` (#1907): sem ele, a aba some. */
  comissaoDisponivel?: boolean;
}) {
  const t = useT();
  const qc = useQueryClient();
  const def = SECAO[secao];
  const [edicao, setEdicao] = useState<Edicao<Record<string, unknown> & { id: string }>>(null);

  const contas = useCatalogo<Conta>("contas");
  const formas = useCatalogo<Forma>("formas_de_pagamento", secao === "formas");
  const planos = useCatalogo<Plano>("planos_de_conta", secao === "plano" || secao === "fornecedores");
  const regras = useCatalogo<Regra>("regras_de_comissao", secao === "comissao" && comissaoDisponivel);
  const recorrencias = useCatalogo<Recorrencia>("recorrencias", secao === "recorrencias");
  const fornecedores = useCatalogo<Fornecedor>("fornecedores", secao === "fornecedores");
  const pessoas = useQuery({
    queryKey: ["team", "assignable"],
    enabled: secao === "comissao",
    queryFn: async () => (await apiClient.get<{ data: Pessoa[] }>("/api/v1/team/assignable")).data,
  });
  const servicos = useQuery({
    queryKey: ["agenda", "tipos"],
    enabled: secao === "comissao",
    queryFn: async () => (await apiClient.get<{ data: Servico[] }>("/api/v1/agenda/tipos")).data,
  });

  const invalidar = (tipo: string) => void qc.invalidateQueries({ queryKey: ["financeiro", "catalogo", tipo] });
  const salvar = useMutation({
    mutationFn: ({ id, corpo }: { id: string | null; corpo: Record<string, unknown> }) =>
      id
        ? apiClient.patch(`/api/v1/financeiro/catalogo/${def.tipo}`, { ...corpo, id })
        : apiClient.post(`/api/v1/financeiro/catalogo/${def.tipo}`, corpo),
    onSuccess: () => {
      invalidar(def.tipo);
      setEdicao(null);
    },
    onError: showApiError,
  });
  const inativar = useMutation({
    mutationFn: (id: string) => apiClient.delete(`/api/v1/financeiro/catalogo/${def.tipo}`, { id }),
    onSuccess: () => invalidar(def.tipo),
    onError: showApiError,
  });

  const nomeDaConta = (id: string | null) =>
    id ? (contas.data?.find((c) => c.id === id)?.name ?? t("conta removida")) : null;
  const nomeDaPessoa = (id: string | null) => {
    if (!id) return t("Qualquer pessoa");
    const p = (pessoas.data ?? []).find((x) => x.user_id === id);
    return p ? rotuloDoMembro(p, t) : t("alguém");
  };
  const nomeDoServico = (id: string | null) =>
    id ? ((servicos.data ?? []).find((x) => x.id === id)?.name ?? t("um serviço")) : t("Qualquer serviço");

  const subtelas = SUBTELAS_DE_AJUSTES.filter((s) => s.id !== "comissao" || comissaoDisponivel);
  const nada = <span className="text-text-subtle">—</span>;

  /** `remover` já vem traduzido (o rótulo do botão de desativar da seção). */
  const acoesDoItem = (item: { id: string }, extra?: { remover?: string }) =>
    podeEditar ? (
      <span className="inline-flex items-center gap-1">
        <Button size="sm" variant="ghost" onClick={() => setEdicao({ item: item as never })} data-testid={`editar-${item.id}`}>
          {t("Editar")}
        </Button>
        <Button
          size="sm"
          variant="ghost"
          disabled={inativar.isPending && inativar.variables === item.id}
          onClick={() => inativar.mutate(item.id)}
          data-testid={`desativar-${item.id}`}
        >
          {inativar.isPending && inativar.variables === item.id ? <Girando /> : null}
          {extra?.remover ?? t("Desativar")}
        </Button>
      </span>
    ) : null;

  // Cada seção vira cabeçalhos + linhas; o desenho (tabela no computador,
  // cartão no celular) é um só.
  let cabecalhos: string[] = [];
  let linhas: Array<{ id: string; celulas: ReactNode[] }> = [];
  let carregando = false;
  if (secao === "contas") {
    carregando = contas.isLoading;
    cabecalhos = [t("Conta"), t("Tipo da conta"), t("Moeda da conta"), t("Saldo inicial")];
    linhas = (contas.data ?? []).map((c) => ({
      id: c.id,
      celulas: [
        c.name,
        t(TIPO_DE_CONTA[c.kind] ?? c.kind),
        c.currency,
        <span key="s" className="tabular-nums">{formatCents(c.opening_balance_cents, c.currency)}</span>,
        acoesDoItem(c),
      ],
    }));
  } else if (secao === "formas") {
    carregando = formas.isLoading;
    cabecalhos = [t("Forma de pagamento"), t("Conta de destino")];
    linhas = (formas.data ?? []).map((f) => ({
      id: f.id,
      celulas: [
        f.name,
        // Sem conta é AVISO, não detalhe: essa forma não consegue fechar comanda.
        nomeDaConta(f.account_id) ?? <span key="a" className="text-warning-fg">⚠️ {t("sem conta definida")}</span>,
        acoesDoItem(f),
      ],
    }));
  } else if (secao === "plano") {
    carregando = planos.isLoading;
    cabecalhos = [t("Nome do plano de contas"), t("Entrada ou saída")];
    linhas = (planos.data ?? []).map((p) => ({
      id: p.id,
      celulas: [p.name, p.direction === "in" ? t("Entrada") : t("Saída"), acoesDoItem(p)],
    }));
  } else if (secao === "comissao") {
    carregando = regras.isLoading;
    cabecalhos = [t("Pessoa"), t("Serviço"), t("Percentual")];
    linhas = (regras.data ?? []).map((r) => ({
      id: r.id,
      celulas: [
        nomeDaPessoa(r.attendant_user_id),
        nomeDoServico(r.event_type_id),
        `${r.percent}%`,
        acoesDoItem(r, { remover: t("Remover regra") }),
      ],
    }));
  } else if (secao === "recorrencias") {
    carregando = recorrencias.isLoading;
    cabecalhos = [t("Nome do lançamento"), t("Entrada ou saída"), t("Dia do mês"), t("Conta"), t("Valor")];
    linhas = (recorrencias.data ?? []).map((r) => ({
      id: r.id,
      celulas: [
        r.name,
        r.direction === "out" ? t("Saída") : t("Entrada"),
        `${t("dia")} ${r.day_of_month}`,
        nomeDaConta(r.account_id) ?? "—",
        <span key="v" className="tabular-nums">{formatCents(r.amount_cents, r.currency)}</span>,
        acoesDoItem(r, { remover: t("Remover lançamento recorrente") }),
      ],
    }));
  } else {
    carregando = fornecedores.isLoading;
    cabecalhos = [t("Fornecedor"), t("CPF, CNPJ ou NIF"), t("E-mail · telefone"), t("Categoria padrão")];
    linhas = (fornecedores.data ?? []).map((f) => {
      const categoria = f.default_account_plan_id
        ? planos.data?.find((p) => p.id === f.default_account_plan_id)?.name
        : null;
      return {
        id: f.id,
        celulas: [
          <span key="n">
            <b className="font-semibold">{f.name}</b>
            {f.notes ? <span className="block text-xs text-text-subtle">{f.notes}</span> : null}
          </span>,
          f.document ? <span key="d" className="font-mono text-[13px]">{f.document}</span> : nada,
          [f.email, f.phone].filter(Boolean).join(" · ") || nada,
          categoria ? <Badge key="c" variant="neutral">{categoria}</Badge> : nada,
          acoesDoItem(f),
        ],
      };
    });
  }

  const botao = podeEditar ? (
    <Button onClick={() => setEdicao({ item: null })} data-testid="abrir-adicionar">
      <Plus aria-hidden />
      {t(def.botao)}
    </Button>
  ) : null;

  return (
    <div className="flex flex-col gap-4 lg:gap-5" data-testid="catalogo-financeiro">
      <CabecalhoDaPagina
        titulo={t("Ajustes")}
        sub={t("Contas, formas de pagamento e como cada lançamento é classificado.")}
        acoes={botao}
      />
      <nav aria-label={t("Seções")} className="flex gap-1 overflow-x-auto border-b border-border" data-testid="abas-dos-ajustes">
        {subtelas.map((s) => (
          <Link
            key={s.id}
            href={s.href}
            aria-current={s.id === secao ? "page" : undefined}
            className={cn(
              "-mb-px flex min-h-11 shrink-0 items-center gap-1.5 border-b-2 border-transparent px-3 text-sm font-medium whitespace-nowrap text-text-muted no-underline hover:text-text lg:min-h-10",
              s.id === secao && "border-ouro font-semibold text-text",
            )}
          >
            {t(s.label)}
            {"novo" in s && s.novo ? (
              <span className="rounded-[4px] border border-ouro-linha bg-ouro-fundo px-1 text-[10px] font-semibold text-ouro-texto">
                {t("novo")}
              </span>
            ) : null}
          </Link>
        ))}
      </nav>
      <p className="text-sm text-text-muted" data-testid="aviso-da-secao">
        {t(def.aviso)}
      </p>

      {carregando ? (
        <EsqueletoDoPainel forma="ranking" quantidade={6} />
      ) : linhas.length === 0 ? (
        <div className="flex flex-col items-center gap-2 rounded-md border border-border bg-surface px-6 py-10 text-center">
          <ListChecks className="size-8 text-text-subtle" aria-hidden />
          <b className="font-display text-base">{t(def.vazio)}</b>
          {botao}
        </div>
      ) : (
        <>
          <table className="w-full overflow-hidden rounded-md border border-border bg-surface text-sm max-lg:hidden" data-testid="tabela-do-catalogo">
            <thead className="bg-surface-elevated">
              <tr className="text-left text-xs font-semibold text-text-subtle">
                {cabecalhos.map((c) => (
                  <th key={c} className="px-4 py-3">
                    {c}
                  </th>
                ))}
                <th className="px-4 py-3 text-right">
                  <span className="sr-only">{t("Ações")}</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {linhas.map((l) => (
                <tr key={l.id} className="border-t border-border">
                  {l.celulas.map((c, i) => (
                    <td key={i} className={cn("px-4 py-3", i === l.celulas.length - 1 && "text-right whitespace-nowrap")}>
                      {c}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
          <ul className="flex flex-col gap-2 lg:hidden">
            {linhas.map((l) => {
              const [primeira, ...resto] = l.celulas;
              const acoes = resto.pop();
              return (
                <li key={l.id} className="grid gap-1 rounded-md border border-border bg-surface p-3 text-sm">
                  <div className="font-semibold">{primeira}</div>
                  <div className="flex flex-wrap gap-x-3 gap-y-0.5 text-xs text-text-muted">
                    {resto.map((c, i) => (
                      <span key={i} className="[overflow-wrap:anywhere]">
                        {c}
                      </span>
                    ))}
                  </div>
                  <div className="flex justify-end">{acoes}</div>
                </li>
              );
            })}
          </ul>
        </>
      )}

      {edicao ? (
        <ModalDoCatalogo
          secao={secao}
          item={edicao.item}
          contas={contas.data ?? []}
          planos={planos.data ?? []}
          pessoas={pessoas.data ?? []}
          servicos={servicos.data ?? []}
          salvando={salvar.isPending}
          onFechar={() => setEdicao(null)}
          onSalvar={(corpo) => salvar.mutate({ id: edicao.item?.id ?? null, corpo })}
        />
      ) : null}
    </div>
  );
}

/** O modal pequeno de criar/editar, com os campos de cada seção. */
function ModalDoCatalogo({
  secao,
  item,
  contas,
  planos,
  pessoas,
  servicos,
  salvando,
  onFechar,
  onSalvar,
}: {
  secao: IdDaSubtelaDeAjustes;
  item: (Record<string, unknown> & { id: string }) | null;
  contas: Conta[];
  planos: Plano[];
  pessoas: Pessoa[];
  servicos: Servico[];
  salvando: boolean;
  onFechar: () => void;
  onSalvar: (corpo: Record<string, unknown>) => void;
}) {
  const t = useT();
  const moedaDaOrg = useMoedaDaOrgAtiva() ?? MOEDA_PADRAO;
  const ed = item !== null;
  const ini = (k: string, padrao = "") => (item && item[k] != null ? String(item[k]) : padrao);
  const centsIni = (k: string) =>
    item && typeof item[k] === "number" ? ((item[k] as number) / 100).toFixed(2).replace(".", ",") : "";
  const [v, setV] = useState(() => ({
    name: ini("name"),
    kind: ini("kind", "bank"),
    currency: ini("currency"),
    opening: centsIni("opening_balance_cents"),
    account_id: ini("account_id"),
    direction: ini("direction", secao === "recorrencias" ? "out" : ""),
    attendant_user_id: ini("attendant_user_id"),
    event_type_id: ini("event_type_id"),
    percent: ini("percent"),
    amount: centsIni("amount_cents"),
    day: ini("day_of_month", "5"),
    documento: ini("document"),
    email: ini("email"),
    phone: ini("phone"),
    default_account_plan_id: ini("default_account_plan_id"),
    notes: ini("notes"),
  }));
  const muda = (k: keyof typeof v) => (e: { target: { value: string } }) =>
    setV((x) => ({ ...x, [k]: e.target.value }));

  // A moeda em que o valor é digitado: a da conta escolhida, senão a da empresa
  // (#3367 — em dólar `1,300` é mil e trezentos).
  const moedaDaConta = (id: string) => contas.find((c) => c.id === id)?.currency;
  const moedaDoSaldo = v.currency || moedaDaOrg;
  const opening = v.opening.trim() === "" ? 0 : parseReaisToCents(v.opening, moedaDoSaldo);
  const amount = parseReaisToCents(v.amount, moedaDaConta(v.account_id) ?? moedaDaOrg);
  const dia = Number(v.day);
  const diaValido = Number.isInteger(dia) && dia >= 1 && dia <= 31;
  const percentual = Number(String(v.percent).replace(",", "."));
  const nomeOk = v.name.trim().length >= 2;

  let titulo = "";
  let descricao: string | null = null;
  let corpo: Record<string, unknown> | null = null;
  let campos: ReactNode = null;
  let nota: string | null = null;
  /** `rotulo` e `ph` chegam já traduzidos (cada seção chama `t()` no literal). */
  const nome = (rotulo: string, ph: string) => (
    <label className={ROTULO}>
      {rotulo}
      <input value={v.name} onChange={muda("name")} placeholder={ph} className={CAMPO} data-testid="campo-nome" autoFocus />
    </label>
  );
  const selectDeConta = (rotulo: string, vazio: string) => (
    <label className={ROTULO}>
      {rotulo}
      <select value={v.account_id} onChange={muda("account_id")} className={CAMPO} data-testid="campo-conta">
        <option value="">{vazio}</option>
        {contas.map((c) => (
          <option key={c.id} value={c.id}>
            {c.name}
          </option>
        ))}
      </select>
    </label>
  );
  const direcao = (comVazio: boolean) => (
    <label className={ROTULO}>
      {t("Entrada ou saída")}
      <select value={v.direction} onChange={muda("direction")} className={CAMPO} data-testid="campo-direcao">
        {/* Começa VAZIO no plano de contas e obriga a escolher: quem cadastra
            depressa aceita o que já vem preenchido. */}
        {comVazio ? <option value="">{t("Entrada ou saída?")}</option> : null}
        <option value="in">{t("Entrada")}</option>
        <option value="out">{t("Saída")}</option>
      </select>
    </label>
  );

  if (secao === "contas") {
    titulo = ed ? t("Editar conta") : t("Adicionar conta");
    nota = t("A moeda da conta não muda depois de criada.");
    campos = (
      <>
        {nome(t("Nome da conta"), t("Ex.: Caixa"))}
        <div className="grid grid-cols-2 gap-3">
          <label className={ROTULO}>
            {t("Tipo da conta")}
            <select value={v.kind} onChange={muda("kind")} className={CAMPO} data-testid="campo-tipo">
              {Object.entries(TIPO_DE_CONTA).map(([k, r]) => (
                <option key={k} value={k}>
                  {t(r)}
                </option>
              ))}
            </select>
          </label>
          <label className={ROTULO}>
            {t("Moeda da conta")}
            <select
              value={v.currency}
              onChange={muda("currency")}
              disabled={ed}
              title={ed ? t("A moeda da conta não muda depois de criada.") : undefined}
              className={`${CAMPO} disabled:opacity-60`}
              data-testid="conta-moeda"
            >
              <option value="">{t("Moeda da empresa")}</option>
              {MOEDAS_SERVIDAS.map((m) => (
                <option key={m} value={m}>
                  {m}
                </option>
              ))}
            </select>
          </label>
        </div>
        <label className={ROTULO}>
          {t("Saldo inicial")}
          <input value={v.opening} onChange={muda("opening")} inputMode="decimal" placeholder="0,00" className={CAMPO} data-testid="campo-saldo-inicial" />
        </label>
      </>
    );
    if (nomeOk && opening !== null)
      corpo = {
        name: v.name.trim(),
        kind: v.kind,
        opening_balance_cents: opening,
        ...(!ed && v.currency ? { currency: v.currency } : {}),
      };
  } else if (secao === "formas") {
    titulo = ed ? t("Editar forma de pagamento") : t("Adicionar forma de pagamento");
    descricao = t("Como o cliente paga. A conta escolhida aqui é onde esse dinheiro entra quando a comanda é fechada.");
    campos = (
      <>
        {nome(t("Nome da forma de pagamento"), t("Ex.: Pix"))}
        {selectDeConta(t("Conta de destino"), t("Decidir depois"))}
      </>
    );
    // Na edição a conta vai SEMPRE: omiti-la quando a pessoa escolhe "Decidir
    // depois" deixaria a conta antiga no lugar.
    if (nomeOk) corpo = ed ? { name: v.name.trim(), account_id: v.account_id || null } : { name: v.name.trim(), ...(v.account_id ? { account_id: v.account_id } : {}) };
  } else if (secao === "plano") {
    titulo = ed ? t("Editar plano de contas") : t("Adicionar plano de contas");
    campos = (
      <>
        {nome(t("Nome do plano de contas"), t("Ex.: Serviços"))}
        {direcao(true)}
      </>
    );
    if (nomeOk && v.direction) corpo = { name: v.name.trim(), direction: v.direction };
  } else if (secao === "comissao") {
    titulo = ed ? t("Editar regra de comissão") : t("Adicionar regra de comissão");
    nota = t(
      "A regra mais específica vence: pessoa e serviço vence pessoa, que vence serviço. Não é o maior percentual que ganha.",
    );
    const pessoa = (id: string) => {
      const p = pessoas.find((x) => x.user_id === id);
      return p ? rotuloDoMembro(p, t) : t("alguém");
    };
    const servico = (id: string) => servicos.find((x) => x.id === id)?.name ?? t("um serviço");
    campos = (
      <>
        <label className={ROTULO}>
          {t("Pessoa")}
          <select value={v.attendant_user_id} onChange={muda("attendant_user_id")} className={CAMPO} data-testid="campo-pessoa">
            <option value="">{t("Qualquer pessoa")}</option>
            {pessoas.map((p) => (
              <option key={p.user_id} value={p.user_id}>
                {rotuloDoMembro(p, t)}
              </option>
            ))}
          </select>
        </label>
        <label className={ROTULO}>
          {t("Serviço")}
          <select value={v.event_type_id} onChange={muda("event_type_id")} className={CAMPO} data-testid="campo-servico">
            <option value="">{t("Qualquer serviço")}</option>
            {servicos.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </select>
        </label>
        <label className={ROTULO}>
          {t("Percentual")}
          <input value={v.percent} onChange={muda("percent")} inputMode="decimal" placeholder="30" className={CAMPO} data-testid="campo-percentual" />
        </label>
        {!v.attendant_user_id && !v.event_type_id ? (
          <p className="text-xs text-text-muted">{t("Escolha ao menos uma pessoa ou um serviço.")}</p>
        ) : null}
      </>
    );
    const temAlvo = v.attendant_user_id !== "" || v.event_type_id !== "";
    if (temAlvo && v.percent !== "" && Number.isFinite(percentual) && percentual >= 0 && percentual <= 100) {
      // O nome é rótulo de lista montado a partir do que foi escolhido.
      const rotulo =
        v.attendant_user_id && v.event_type_id
          ? `${pessoa(v.attendant_user_id)} · ${servico(v.event_type_id)}`
          : v.attendant_user_id
            ? pessoa(v.attendant_user_id)
            : servico(v.event_type_id);
      corpo = {
        name: rotulo,
        attendant_user_id: v.attendant_user_id || null,
        event_type_id: v.event_type_id || null,
        percent: percentual,
      };
    }
  } else if (secao === "recorrencias") {
    titulo = ed ? t("Editar lançamento recorrente") : t("Adicionar lançamento recorrente");
    descricao = t("Aluguel, internet, contador. O sistema abre a conta no dia certo.");
    nota = t("Nasce como conta a pagar, nunca como paga: o sistema sabe que vence, não sabe se você pagou.");
    campos = (
      <>
        {nome(t("Nome do lançamento"), t("Ex.: Aluguel"))}
        <div className="grid grid-cols-2 gap-3">
          {direcao(false)}
          <label className={ROTULO}>
            {t("Dia do mês")}
            <input value={v.day} onChange={muda("day")} inputMode="numeric" className={CAMPO} data-testid="campo-dia" />
          </label>
        </div>
        {selectDeConta(t("Conta"), t("Escolha a conta"))}
        <label className={ROTULO}>
          {t("Valor")}
          <input value={v.amount} onChange={muda("amount")} inputMode="decimal" placeholder="0,00" className={CAMPO} data-testid="campo-valor" />
        </label>
        {diaValido && dia > 28 ? (
          <p className="text-xs text-text-muted">{t("Nos meses mais curtos, cai no último dia do mês.")}</p>
        ) : null}
      </>
    );
    if (nomeOk && amount !== null && amount > 0 && diaValido && v.account_id)
      corpo = {
        name: v.name.trim(),
        account_id: v.account_id,
        direction: v.direction || "out",
        amount_cents: amount,
        day_of_month: dia,
      };
  } else {
    titulo = ed ? t("Editar fornecedor") : t("Novo fornecedor");
    descricao = t("Para quem a empresa paga. Não vira contato do CRM.");
    nota = t("A categoria padrão já vem escolhida em cada novo a pagar deste fornecedor.");
    campos = (
      <>
        {nome(t("Nome"), t("Ex.: Distribuidora Modelo"))}
        <label className={ROTULO}>
          {t("CPF, CNPJ ou NIF (opcional)")}
          <input value={v.documento} onChange={muda("documento")} placeholder={t("Só números")} className={CAMPO} data-testid="campo-documento" />
        </label>
        <div className="grid gap-3 sm:grid-cols-2">
          <label className={ROTULO}>
            {t("E-mail")}
            <input type="email" value={v.email} onChange={muda("email")} placeholder="nome@empresa.com" className={CAMPO} data-testid="campo-email" />
          </label>
          <label className={ROTULO}>
            {t("Telefone")}
            <input value={v.phone} onChange={muda("phone")} inputMode="tel" placeholder="(00) 0000-0000" className={CAMPO} data-testid="campo-telefone" />
          </label>
        </div>
        <label className={ROTULO}>
          {t("Categoria padrão (opcional)")}
          <select value={v.default_account_plan_id} onChange={muda("default_account_plan_id")} className={CAMPO} data-testid="campo-categoria">
            <option value="">{t("Nenhuma")}</option>
            {planos
              .filter((p) => p.direction === "out")
              .map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
          </select>
        </label>
        <label className={ROTULO}>
          {t("Observação")}
          <textarea
            value={v.notes}
            onChange={muda("notes")}
            placeholder={t("Ex.: paga por boleto até o dia 10")}
            className={`${CAMPO} h-16 py-2`}
            data-testid="campo-observacao"
          />
        </label>
      </>
    );
    if (nomeOk)
      corpo = {
        name: v.name.trim(),
        document: v.documento.trim() || null,
        email: v.email.trim() || null,
        phone: v.phone.trim() || null,
        default_account_plan_id: v.default_account_plan_id || null,
        notes: v.notes.trim() || null,
      };
  }

  return (
    <Dialog open onOpenChange={(aberto) => (aberto ? null : onFechar())}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{titulo}</DialogTitle>
          {descricao ? <DialogDescription>{descricao}</DialogDescription> : null}
        </DialogHeader>
        <form
          id="modal-do-catalogo"
          className="grid gap-3"
          onSubmit={(e) => {
            e.preventDefault();
            if (corpo && !salvando) onSalvar(corpo);
          }}
        >
          {campos}
          {nota ? (
            <p className="flex items-start gap-1.5 text-xs text-text-muted">
              <Info className="mt-0.5 size-3.5 shrink-0" aria-hidden />
              {nota}
            </p>
          ) : null}
        </form>
        <DialogFooter>
          <Button type="button" variant="secondary" onClick={onFechar}>
            {t("Cancelar")}
          </Button>
          <Button type="submit" form="modal-do-catalogo" disabled={!corpo || salvando} data-testid="salvar-do-catalogo">
            {salvando ? <Girando /> : null}
            {t("Salvar")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
