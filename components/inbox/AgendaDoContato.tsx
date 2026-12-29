"use client";
/**
 * A SEÇÃO "AGENDA" DO PAINEL DA CONVERSA — o `sideSec('agenda')` do protótipo:
 * o próximo horário marcado com este contato (a data num quadradinho, o título,
 * o horário) ou "Nenhum horário marcado.", e o "Marcar" no título da seção.
 *
 * Lê a MESMA rota da Agenda (`GET /api/v1/agenda/agendamentos?contact_id=`),
 * com o recorte de agora até 60 dias: a rota recusa listagem sem recorte, e o
 * que o atendimento quer saber é o que vem pela frente.
 *
 * ⚠️ O teto é da rota: períodos acima de `MAXIMO_DE_DIAS` (62, em
 * `lib/agenda/consulta.ts`) voltam 422 `agenda_listagem_janela_invalida`. Com
 * 180 dias a seção nunca carregava e o console acusava o 422 a cada conversa
 * aberta (e2e `extensoes-turno-laudos`, CI do bloco B em 27/12/2026).
 */
import Link from "next/link";
import { useMemo } from "react";
import { useQuery } from "@tanstack/react-query";

import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { SecaoDoPainel } from "@/components/inbox/SecaoDoPainel";
import { useT } from "@/hooks/i18n/useT";
import { useLocaleDeData } from "@/hooks/i18n/useLocaleDeData";
import { apiClient } from "@/lib/api/client";

interface Proximo {
  id: string;
  titulo: string;
  iniciaEm: string;
  terminaEm: string;
  situacao: string;
  /** Nulo na ocupação vinda do Google ("Ocupado"), que não é deste contato. */
  contatoId?: string | null;
}

/** Abaixo do `MAXIMO_DE_DIAS` (62) da rota, com folga para a virada do horário de verão. */
const DIAS_PARA_A_FRENTE = 60;

const SITUACOES_ENCERRADAS = new Set(["cancelado", "cancelada", "faltou", "nao_compareceu", "concluido", "concluida"]);

export function AgendaDoContato({ contactId, conversationId }: { contactId: string; conversationId: string }) {
  const t = useT();
  const locale = useLocaleDeData();
  const recorte = useMemo(() => {
    const de = new Date();
    const ate = new Date(de.getTime() + DIAS_PARA_A_FRENTE * 24 * 60 * 60 * 1000);
    return { de: de.toISOString(), ate: ate.toISOString() };
  }, []);
  const q = useQuery({
    queryKey: ["agenda", "do-contato", contactId],
    queryFn: async (): Promise<Proximo[]> => {
      const qs = new URLSearchParams({ contact_id: contactId, de: recorte.de, ate: recorte.ate, limite: "20" });
      const r = await apiClient.get<{ data: Proximo[] }>(`/api/v1/agenda/agendamentos?${qs.toString()}`);
      return Array.isArray(r.data) ? r.data : [];
    },
  });
  // A rota soma à resposta a ocupação do Google (bloco anônimo, sem contato)
  // quando há recorte de datas: ela não é horário deste contato.
  const proximo = (q.data ?? [])
    .filter((a) => a.contatoId === contactId && !SITUACOES_ENCERRADAS.has(a.situacao))
    .sort((a, b) => a.iniciaEm.localeCompare(b.iniciaEm))[0];
  const hora = (iso: string) =>
    new Intl.DateTimeFormat(locale.code ?? "pt-BR", { hour: "2-digit", minute: "2-digit" }).format(new Date(iso));

  return (
    <SecaoDoPainel
      id="agenda"
      testId="inbox-agenda"
      titulo={t("Agenda")}
      acao={
        <Button asChild size="sm" variant="ghost" className="px-2 text-[13px] font-semibold text-text">
          <Link href={`/app/agenda?contato=${contactId}&conversa=${conversationId}`}>{t("Marcar")}</Link>
        </Button>
      }
    >
      {q.isPending ? (
        <Skeleton className="h-12 w-full" />
      ) : proximo ? (
        <Link
          href={`/app/agenda?compromisso=${proximo.id}`}
          className="flex min-w-0 items-center gap-3 rounded-md text-inherit no-underline hover:bg-surface-elevated"
          data-testid="agenda-proximo-horario"
        >
          <span className="grid w-11 shrink-0 justify-items-center rounded-md border border-border bg-surface py-1 leading-none">
            <small className="font-mono text-[10px] uppercase text-text-muted">
              {new Intl.DateTimeFormat(locale.code ?? "pt-BR", { weekday: "short" }).format(new Date(proximo.iniciaEm))}
            </small>
            <span className="font-display text-lg font-semibold">
              {new Date(proximo.iniciaEm).getDate()}
            </span>
          </span>
          <span className="min-w-0">
            <span className="block truncate text-[13px] font-semibold">{proximo.titulo}</span>
            <span className="block text-xs text-text-muted tabular-nums">
              {hora(proximo.iniciaEm)}–{hora(proximo.terminaEm)}
            </span>
          </span>
        </Link>
      ) : (
        <p className="text-[13px] text-text-muted">{t("Nenhum horário marcado.")}</p>
      )}
    </SecaoDoPainel>
  );
}
