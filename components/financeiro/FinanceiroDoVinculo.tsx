"use client";

/**
 * O BLOCO "FINANCEIRO" do cliente e do negócio (spec do financeiro, item 1):
 * o que está em aberto (com os vencidos destacados), o que foi pago e o total
 * por moeda, mais os últimos lançamentos e o link para o Faturamento filtrado.
 *
 * O dado é o GET do Faturamento filtrado por `contact_id` ou `crm_lead_id`
 * (migration 9850); a conta é `resumirLancamentos` (só soma o que veio).
 *
 * QUEM VÊ é quem vê o Faturamento: membro da organização ativa, de `viewer`
 * para cima (`app/app/faturamento/page.tsx` e o `role: "viewer"` do GET). Sem
 * organização ativa, ou com o GET recusando (401/403), o bloco não aparece —
 * mostrar um cartão de erro a quem não pode ver ensinaria a pedir o que não
 * vem.
 *
 * A MOLDURA é de quem chama: a ficha do contato usa o `CartaoDoKit`, o dossiê
 * do negócio a `SecaoDoDossie`, a gaveta um sobretítulo. Com `ocultarVazio`
 * (a gaveta, que segue o protótipo), sem lançamento o bloco some; nas fichas,
 * diz "Nenhum lançamento ligado." como o cartão irmão "Últimas compras".
 */
import Link from "next/link";
import type { ReactNode } from "react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { useLancamentosDoVinculo } from "@/hooks/financeiro/useLancamentosDoVinculo";
import { useTagDeIdioma } from "@/hooks/i18n/useLocaleDeData";
import { useT } from "@/hooks/i18n/useT";
import { diaDeHojeNoFuso } from "@/lib/agenda/semana-semente";
import { ApiError } from "@/lib/api/types";
import { roleAtLeast } from "@/lib/auth/types";
import { diaMesAno } from "@/lib/i18n/datas";
import {
  estaVencido,
  hrefDoFaturamento,
  resumirLancamentos,
  type VinculoFinanceiro,
} from "@/lib/financeiro/resumo-do-vinculo";
import { formatCents, formatSomaPorMoeda } from "@/lib/money";
import { fusoUtilizavel } from "@/lib/tempo/fusos";

/** O pedaço da organização ativa que o bloco usa — quem chama já o tem em mãos. */
export type OrgDoBloco = { role: string; timezone?: string | null; currency?: string | null };

function semAcesso(erro: unknown): boolean {
  return erro instanceof ApiError && (erro.status === 401 || erro.status === 403);
}

export function FinanceiroDoVinculo({
  org,
  vinculo,
  moldura,
  ocultarVazio = false,
  agora,
}: {
  /** A organização ativa (`activeOrg`); `null` = sem organização, o bloco não aparece. */
  org: OrgDoBloco | null | undefined;
  vinculo: VinculoFinanceiro;
  moldura: (conteudo: ReactNode) => ReactNode;
  ocultarVazio?: boolean;
  /** Só para teste: o instante que decide "hoje". */
  agora?: Date;
}) {
  const t = useT();
  const tag = useTagDeIdioma();
  const podeVer = Boolean(org && roleAtLeast(org.role, "viewer"));
  const q = useLancamentosDoVinculo(vinculo, podeVer);

  if (!podeVer) return null;
  if (q.isError && semAcesso(q.error)) return null;
  if (q.isLoading) return ocultarVazio ? null : moldura(null);

  if (q.isError) {
    return moldura(
      <div className="grid justify-items-start gap-2" data-testid="financeiro-do-vinculo">
        <p className="text-sm text-error-fg">{t("Não consegui ler os lançamentos.")}</p>
        <Button size="sm" variant="outline" onClick={() => void q.refetch()}>
          {t("Tentar de novo")}
        </Button>
      </div>,
    );
  }

  const linhas = q.data ?? [];
  if (linhas.length === 0) {
    if (ocultarVazio) return null;
    return moldura(
      <p className="text-sm text-text-subtle" data-testid="financeiro-do-vinculo-vazio">
        {t("Nenhum lançamento ligado.")}
      </p>,
    );
  }

  const hoje = diaDeHojeNoFuso(agora ?? new Date(), fusoUtilizavel(org?.timezone));
  const resumo = resumirLancamentos(linhas, hoje);
  const primeira = org?.currency?.toUpperCase();
  const soma = (mapa: Map<string, number>) =>
    mapa.size === 0 ? "—" : formatSomaPorMoeda(mapa, formatCents, { primeira });

  return moldura(
    <div className="grid gap-3" data-testid="financeiro-do-vinculo">
      <dl className="m-0 grid grid-cols-2 gap-3 leading-[1.4]">
        <div className="min-w-0">
          <dt className="text-xs text-text-subtle">{t("Em aberto")}</dt>
          <dd
            className="m-0 text-base font-semibold tabular-nums [overflow-wrap:anywhere]"
            data-testid="financeiro-em-aberto"
          >
            {soma(resumo.emAberto)}
          </dd>
        </div>
        <div className="min-w-0">
          <dt className="text-xs text-text-subtle">{t("Pago")}</dt>
          <dd
            className="m-0 text-base font-semibold tabular-nums [overflow-wrap:anywhere]"
            data-testid="financeiro-pago"
          >
            {soma(resumo.pago)}
          </dd>
        </div>
      </dl>

      {resumo.quantidadeVencidos > 0 && (
        <Link
          href={hrefDoFaturamento(vinculo, { vencidos: true })}
          data-testid="financeiro-vencido"
          className="flex min-h-11 items-center justify-between gap-2 rounded-md bg-error-bg px-3 py-2 text-sm text-error-fg"
        >
          <span>
            {(resumo.quantidadeVencidos === 1 ? t("1 vencido") : t("{n} vencidos")).replace(
              "{n}",
              String(resumo.quantidadeVencidos),
            )}
          </span>
          <span className="font-semibold tabular-nums [overflow-wrap:anywhere]">
            {soma(resumo.vencido)}
          </span>
        </Link>
      )}

      <ul className="m-0 list-none border-t border-border p-0">
        {resumo.ultimos.map((l) => (
          <li
            key={l.id}
            data-testid={`financeiro-lancamento-${l.id}`}
            className="flex min-h-11 items-center gap-3 border-b border-border py-2 text-sm"
          >
            <span className="min-w-0 flex-1">
              <span className="block truncate">{l.description ?? "—"}</span>
              <span className="text-xs text-text-subtle">
                {diaMesAno(l.entry_date, tag) ?? l.entry_date}
              </span>
            </span>
            <span className="shrink-0 tabular-nums">
              {l.direction === "out" ? "− " : ""}
              {formatCents(l.amount_cents, l.currency)}
            </span>
            {l.status === "paid" ? (
              <Badge variant="success">{t("Pago")}</Badge>
            ) : estaVencido(l, hoje) ? (
              <Badge variant="error">{t("Vencido")}</Badge>
            ) : (
              <Badge variant="warning">{t("A pagar")}</Badge>
            )}
          </li>
        ))}
      </ul>

      <Link
        href={hrefDoFaturamento(vinculo)}
        data-testid="financeiro-ver-no-faturamento"
        className="inline-flex min-h-11 items-center text-sm font-medium text-text-muted underline-offset-2 hover:text-text hover:underline"
      >
        {resumo.total > resumo.ultimos.length
          ? t("Ver os {n} no Faturamento").replace("{n}", String(resumo.total))
          : t("Ver no Faturamento")}
      </Link>
    </div>,
  );
}
