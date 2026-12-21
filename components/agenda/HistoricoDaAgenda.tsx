"use client";
import Link from "next/link";

import { useLocaleDeData } from "@/hooks/i18n/useLocaleDeData";

import { useT } from "@/hooks/i18n/useT";

import { format, isBefore } from "date-fns";
import * as React from "react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { MagnifyingGlass } from "@/lib/ui/icons";
import { cn } from "@/lib/utils";

import { ROTULO_DA_SITUACAO } from "@/lib/agenda/tipos";

import type { Agendamento, Pessoa, SituacaoDoAgendamento } from "./tipos";
import { dataDeParede } from "@/lib/agenda/fuso";

/**
 * As quatro divisões do histórico.
 *
 * São as do cal.com em pt-br, e a ordem não é alfabética nem cronológica: é a
 * ordem em que quem atende PRECISA delas. "Próximos" primeiro porque é o que se
 * abre de manhã; "Aguardando confirmação" segundo porque é o que exige ação
 * hoje; passados e cancelados são consulta.
 */
const ABAS = [
  { id: "proximos", rotulo: "Próximos" },
  { id: "aguardando", rotulo: "Aguardando confirmação" },
  { id: "passados", rotulo: "Passados" },
  { id: "cancelados", rotulo: "Cancelados" },
] as const;

export type AbaDoHistorico = (typeof ABAS)[number]["id"];

/**
 * A VARIANTE do selo por situação. O RÓTULO não mora aqui.
 *
 * `ROTULO_DA_SITUACAO` (`lib/agenda/tipos.ts`) já traduz os cinco valores do
 * banco para pt-br, espelhado no CHECK da migration por invariante. Manter uma
 * segunda tradução aqui seria um segundo lugar para a mesma verdade — e foi
 * exatamente esse duplo vocabulário que o Arquiteto pegou antes de a tela ligar
 * ao banco.
 *
 * O que é da TELA e fica: qual cor de selo cada situação recebe.
 */
const VARIANTE_DA_SITUACAO: Record<
  SituacaoDoAgendamento,
  "default" | "neutral" | "success" | "warning" | "error"
> = {
  confirmed: "success",
  pending: "warning",
  cancelled: "neutral",
  completed: "success",
  no_show: "error",
};

function separar(agendamentos: Agendamento[], agora: Date): Record<AbaDoHistorico, Agendamento[]> {
  const vazio: Record<AbaDoHistorico, Agendamento[]> = {
    proximos: [],
    aguardando: [],
    passados: [],
    cancelados: [],
  };
  for (const a of agendamentos) {
    // Cancelado sai das outras abas SEMPRE, mesmo sendo futuro: quem abre
    // "Próximos" está perguntando o que vai acontecer, e um cancelado ali seria
    // uma resposta errada com cara de certa.
    if (a.situacao === "cancelled") {
      vazio.cancelados.push(a);
      continue;
    }
    if (a.situacao === "pending") {
      vazio.aguardando.push(a);
      continue;
    }
    (isBefore(new Date(a.comeca), agora) ? vazio.passados : vazio.proximos).push(a);
  }
  return vazio;
}

/**
 * Histórico — LISTA, não grade.
 *
 * A grade responde "como está meu dia"; a lista responde "o que aconteceu com
 * esta pessoa". São perguntas diferentes, e espremer a segunda numa grade é o
 * que faz produto de agenda virar planilha.
 *
 * ⚠️ Alimentado pelo CHAMADOR. Este componente não busca nada: quando a frente 1
 * expuser a rota, o que muda é quem passa a prop.
 */
export function HistoricoDaAgenda({
  agendamentos,
  pessoas,
  agora,
  fuso,
  onRemarcar,
  onCancelar,
  onRealizado,
  onFaltou,
  onConfirmar,
  className,
}: {
  agendamentos: Agendamento[];
  pessoas: Pessoa[];
  agora: Date;
  /**
   * O fuso RESOLVIDO da organização. Sem ele a lista imprime o relógio do
   * navegador e diverge da grade ao lado — a mesma tela dizendo duas horas
   * para o mesmo compromisso (issue #1362, e2e `:171`).
   */
  fuso: string;
  onRemarcar?: (id: string) => void;
  onCancelar?: (id: string) => void;
  /**
   * Decisão 17: sem estes dois, `realizado` e `faltou` ficam SEM ESCRITOR.
   * O vocabulário existe no tipo, o banco aceita, e nenhuma tela produz o
   * valor — e o aviso da Central que pede "este atendimento aconteceu?" não
   * tem para onde mandar o clique. Campo sem escritor é o mesmo defeito de
   * evento sem consumidor, visto do outro lado.
   */
  onRealizado?: (id: string) => void;
  onFaltou?: (id: string) => void;
  /**
   * O MESMO defeito da Decisão 17, na transição de cima: `pending → confirmed`
   * tem rota (`PATCH` aceita `status: "confirmed"`), tem regra (`lib/agenda/laco.ts`)
   * e tem escritor pela IA (`crm_confirm_appointment`) — e NENHUM pela tela.
   *
   * Consequência: num negócio que escolheu "uma pessoa aprova cada horário"
   * (`requires_confirmation`), o pedido chega na aba certa e a equipe não tem
   * como dizer sim. Ou o cliente responde no WhatsApp e a IA confirma, ou o
   * prazo vence e `agenda-expira-pendentes` cancela. Quem aprova é todo mundo
   * menos quem deveria.
   */
  onConfirmar?: (id: string) => void;
  className?: string;
}) {
  const localeDaData = useLocaleDeData();
  const t = useT();
  const [aba, setAba] = React.useState<AbaDoHistorico>("proximos");
  const grupos = React.useMemo(() => separar(agendamentos, agora), [agendamentos, agora]);
  const [filtro, setFiltro] = React.useState("");
  const termo = semAcento(filtro.trim());
  const daAba = termo
    ? grupos[aba].filter((a) =>
        semAcento(`${a.titulo} ${a.quemSeraAtendido ?? ""} ${a.tipo ?? ""}`).includes(termo),
      )
    : grupos[aba];

  // Protótipo #/agenda/historico: o campo "Filtrar o histórico", as abas com
  // fio embaixo e contador, e a tabela Quando / Compromisso / Com / Situação
  // com as ações à direita (Remarcar em contorno, Cancelar discreto).
  return (
    <div
      data-testid="historico-da-agenda"
      data-aba={aba}
      className={cn("flex min-h-0 flex-col gap-5", className)}
    >
      <div className="relative w-full sm:w-[360px]">
        <MagnifyingGlass
          size={16}
          className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-text-muted"
          aria-hidden
        />
        <Input
          type="search"
          value={filtro}
          onChange={(e) => setFiltro(e.target.value)}
          placeholder={t("Filtrar o histórico")}
          aria-label={t("Filtrar o histórico")}
          className="h-10 w-full border-transparent bg-surface-elevated pl-9 hover:border-border-strong"
        />
      </div>

      <div
        role="tablist"
        aria-label={t("Situação do compromisso")}
        className="flex gap-1 overflow-x-auto border-b border-border"
      >
        {ABAS.map((a) => {
          const n = grupos[a.id].length;
          return (
            <button
              key={a.id}
              role="tab"
              type="button"
              data-testid={`aba-${a.id}`}
              aria-selected={aba === a.id}
              onClick={() => setAba(a.id)}
              className={cn(
                "-mb-px flex items-center gap-2 whitespace-nowrap border-b-2 px-3 py-2.5 text-sm font-medium transition-colors duration-fast ease-out",
                "focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent-500",
                aba === a.id ? "border-text text-text" : "border-transparent text-text-muted hover:text-text",
              )}
            >
              <span>{t(a.rotulo)}</span>
              {/* O contador vem SEMPRE, inclusive zero: "Cancelados 0" responde a
                  pergunta sem gastar um clique. */}
              <span
                data-testid={`contador-${a.id}`}
                className="rounded-full bg-surface-elevated px-1.5 font-mono text-[11px] tabular-nums text-text-muted"
              >
                {n}
              </span>
            </button>
          );
        })}
      </div>

      <div className="min-h-0 flex-1 overflow-auto rounded-lg border border-border bg-surface">
        {daAba.length === 0 ? (
          <p data-testid="historico-vazio" className="p-8 text-center text-sm text-text-muted">
            {aba === "proximos" && t("Nada marcado daqui para a frente.")}
            {aba === "aguardando" && t("Ninguém esperando confirmação.")}
            {aba === "passados" && t("Ainda não há atendimentos concluídos.")}
            {aba === "cancelados" && t("Nenhum cancelamento.")}
          </p>
        ) : (
          <table className="w-full text-sm">
            <thead className="max-md:hidden">
              <tr className="border-b border-border text-left text-xs text-text-muted">
                <th scope="col" className="px-4 py-2.5 font-semibold">{t("Quando")}</th>
                <th scope="col" className="px-4 py-2.5 font-semibold">{t("Compromisso")}</th>
                <th scope="col" className="px-4 py-2.5 font-semibold">{t("Com")}</th>
                <th scope="col" className="px-4 py-2.5 font-semibold">{t("Situação")}</th>
                <th scope="col" className="px-4 py-2.5"><span className="sr-only">{t("Ações")}</span></th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border max-md:block">
              {daAba.map((a) => {
                const pessoa = pessoas.find((p) => p.id === a.responsavelId);
                const variante = VARIANTE_DA_SITUACAO[a.situacao];
                const comeca = dataDeParede(new Date(a.comeca), fuso);
                return (
                  <tr
                    key={a.id}
                    data-testid={`linha-${a.id}`}
                    className="max-md:flex max-md:flex-wrap max-md:items-center max-md:gap-x-3 max-md:gap-y-1 max-md:px-3 max-md:py-2.5"
                  >
                    <td className="whitespace-nowrap px-4 py-3.5 font-mono text-[13px] max-md:p-0 max-md:text-xs">
                      {format(comeca, "EEE d", { locale: localeDaData }).toLowerCase()} · {format(comeca, "HH:mm")}
                    </td>
                    <td className="px-4 py-3.5 max-md:order-first max-md:basis-full max-md:p-0">
                      {/* `titulo` é DADO DO OPERADOR; só o fallback é rótulo nosso. */}
                      <Link className="font-semibold underline-offset-4 hover:underline" href={`/app/agenda?compromisso=${a.id}`}>
                        {a.titulo || a.tipo || t("Agendamento")}
                      </Link>
                    </td>
                    <td className="px-4 py-3.5 max-md:p-0 max-md:text-xs">
                      {a.quemSeraAtendido ?? (pessoa ? pessoa.nome : "—")}
                    </td>
                    <td className="px-4 py-3.5 max-md:p-0">
                      <Badge variant={variante} className="shrink-0">
                        {t(ROTULO_DA_SITUACAO[a.situacao])}
                      </Badge>
                    </td>
                    <td className="px-4 py-2.5 max-md:basis-full max-md:p-0">
                      <div className="flex items-center justify-end gap-2 max-md:justify-start">
                        {aba === "aguardando" && (
                          // PRIMEIRO na ordem: confirmar é o que se faz com a
                          // maioria dos pedidos desta aba.
                          <Button
                            variant="default"
                            size="sm"
                            data-testid={`confirmar-${a.id}`}
                            disabled={!onConfirmar}
                            onClick={() => onConfirmar?.(a.id)}
                          >
                            {t("Confirmar")}
                          </Button>
                        )}
                        {(aba === "proximos" || aba === "aguardando") && (
                          <>
                            <Button
                              variant="outline"
                              size="sm"
                              data-testid={`remarcar-${a.id}`}
                              disabled={!onRemarcar}
                              onClick={() => onRemarcar?.(a.id)}
                            >
                              {t("Remarcar")}
                            </Button>
                            <Button
                              variant="ghost"
                              size="sm"
                              data-testid={`cancelar-${a.id}`}
                              disabled={!onCancelar}
                              onClick={() => onCancelar?.(a.id)}
                            >
                              {t("Cancelar")}
                            </Button>
                          </>
                        )}
                        {aba === "passados" &&
                          a.situacao !== "completed" &&
                          a.situacao !== "no_show" && (
                            // Decisão 17: só enquanto o desfecho não foi registrado.
                            <>
                              <Button
                                variant="outline"
                                size="sm"
                                data-testid={`realizado-${a.id}`}
                                disabled={!onRealizado}
                                onClick={() => onRealizado?.(a.id)}
                              >
                                {t("Realizado")}
                              </Button>
                              <Button
                                variant="ghost"
                                size="sm"
                                data-testid={`faltou-${a.id}`}
                                disabled={!onFaltou}
                                onClick={() => onFaltou?.(a.id)}
                              >
                                {t("Faltou")}
                              </Button>
                            </>
                          )}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
}

function semAcento(s: string): string {
  return s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
}
