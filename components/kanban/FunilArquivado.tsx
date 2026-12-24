"use client";

/**
 * FUNIL ARQUIVADO (protótipo `#/funil/arquivado`, rodada de fidelidade 22/12/2026).
 *
 * O "Abrir" da gaveta "Funis arquivados" leva a esta página: "‹ Funis", o nome
 * do funil com "Funil arquivado · somente leitura", o aviso e a tabela Lead ·
 * Etapa · Valor · Última atividade. Antes o endereço abria o quadro inteiro em
 * modo leitura (#1298); a promessa continua a mesma — abrir é OLHAR, nada aqui
 * grava. Tirar do arquivo é em Funis.
 *
 * A leitura é a do quadro (`useBoard`): a mesma rota, a mesma RLS, sem consulta nova.
 */
import Link from "next/link";

import { Aviso } from "@/components/ui/aviso";
import { Button } from "@/components/ui/button";
import { CabecalhoDaPagina } from "@/components/ui/cabecalho-da-pagina";
import { Card } from "@/components/ui/card";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { VoltarPara } from "@/components/crm-b2b/kit-da-ficha";
import { BotaoConfigurarDaArea } from "@/components/shell/BotaoConfigurarDaArea";
import { useBoard } from "@/hooks/kanban/useBoard";
import { useT } from "@/hooks/i18n/useT";
import { useTelaDeCelular } from "@/hooks/ui/useTelaDeCelular";
import type { Lead } from "@/lib/types/leads";

function valorDoLead(lead: Lead): string {
  if (lead.value_cents == null) return "—";
  try {
    return (lead.value_cents / 100).toLocaleString("pt-BR", {
      style: "currency",
      currency: lead.currency || "BRL",
      maximumFractionDigits: 0,
    });
  } catch {
    return (lead.value_cents / 100).toLocaleString("pt-BR");
  }
}

export function FunilArquivado({ pipelineId, nome }: { pipelineId: string; nome: string }) {
  const t = useT();
  const { data, isLoading, error } = useBoard(pipelineId, null);
  const recarregar = () => window.location.reload();
  // Celular (protótipo `mobile-novo`, `#/funil/arquivado`): barra da sub-tela
  // com o nome, a lista em cartão ("etapa · valor · data") e o Configurar preso
  // embaixo. Os mesmos dados e a mesma leitura do computador.
  const celular = useTelaDeCelular();
  const dataDe = (lead: Lead) =>
    new Date(lead.last_activity_at ?? lead.updated_at).toLocaleDateString(undefined, {
      day: "2-digit",
      month: "2-digit",
      year: "numeric",
    });

  const etapaDe = (lead: Lead): string => {
    if (lead.status === "won") return t("Ganho");
    if (lead.status === "lost") return t("Perdido");
    return data?.stages.find((s) => s.id === lead.stage_id)?.name ?? "—";
  };

  return (
    <div className={celular ? "flex flex-col gap-3.5 pb-20" : "flex flex-col gap-6"}>
      <CabecalhoDaPagina
        antes={<VoltarPara href="/app/kanban?lista=1" rotulo={t("Funis")} />}
        voltar={{ href: "/app/kanban?lista=1", rotulo: t("Funis") }}
        titulo={data?.pipeline.name ?? nome}
        sub={celular ? undefined : t("Funil arquivado · somente leitura")}
        acoes={<BotaoConfigurarDaArea area="funil" className="max-lg:hidden" />}
      />
      <Aviso tipo="warning" titulo={t("Este funil está arquivado")} data-testid="funil-arquivado-aviso">
        {t("Você pode olhar os leads, mas não mover nem criar.")}{" "}
        <Link href="/app/kanban?lista=1" className="underline" data-testid="funil-arquivado-ir-para-funis">
          {t("Ir para Funis")}
        </Link>{" "}
        {t("para tirar do arquivo.")}
      </Aviso>

      {error ? (
        <Aviso
          tipo="danger"
          titulo={t("Não consegui carregar este funil")}
          acoes={
            <Button size="sm" variant="outline" onClick={recarregar}>
              {t("Tentar novamente")}
            </Button>
          }
        >
          {t("Verifique a conexão.")}
        </Aviso>
      ) : isLoading || !data ? (
        <p className="flex items-center gap-2 text-[13px] text-text-subtle" role="status">
          <span className="size-4 animate-spin rounded-full border-2 border-border border-t-text-muted" aria-hidden />
          {t("Carregando…")}
        </p>
      ) : celular ? (
        data.leads.length === 0 ? (
          <p className="rounded-[16px] border border-border bg-surface p-4 text-[14.5px] text-text-muted">
            {t("Nenhum lead neste funil.")}
          </p>
        ) : (
          <ul
            className="divide-y divide-border rounded-[16px] border border-border bg-surface px-4"
            data-testid="funil-arquivado-em-cartao"
          >
            {data.leads.map((lead) => (
              <li key={lead.id} className="grid gap-0.5 py-3">
                <span className="text-[16px] font-semibold wrap-anywhere">
                  {lead.title || t("Lead sem título")}
                </span>
                <span className="text-[13.5px] text-text-muted">
                  {[etapaDe(lead), lead.value_cents == null ? null : valorDoLead(lead), dataDe(lead)]
                    .filter(Boolean)
                    .join(" · ")}
                </span>
              </li>
            ))}
          </ul>
        )
      ) : (
        <Card className="overflow-hidden">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>{t("Lead")}</TableHead>
                <TableHead>{t("Etapa")}</TableHead>
                <TableHead className="text-right">{t("Valor")}</TableHead>
                <TableHead>{t("Última atividade")}</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {data.leads.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={4} className="text-text-muted">
                    {t("Nenhum lead neste funil.")}
                  </TableCell>
                </TableRow>
              ) : (
                data.leads.map((lead) => (
                  <TableRow key={lead.id}>
                    <TableCell>{lead.title || t("Lead sem título")}</TableCell>
                    <TableCell>{etapaDe(lead)}</TableCell>
                    <TableCell className="text-right tabular-nums">{valorDoLead(lead)}</TableCell>
                    <TableCell>{dataDe(lead)}</TableCell>
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
        </Card>
      )}
      {celular && (
        // O "Configurar" preso embaixo, logo acima da barra de abas.
        <div
          className="fixed inset-x-0 z-30 flex justify-end border-t border-border bg-surface px-4 py-3"
          style={{ bottom: "max(var(--rodape-ocupado, 0px), env(safe-area-inset-bottom, 0px))" }}
        >
          <BotaoConfigurarDaArea
            area="funil"
            className="h-11 rounded-[12px] border border-border-control px-4 text-[15px]"
          />
        </div>
      )}
    </div>
  );
}
