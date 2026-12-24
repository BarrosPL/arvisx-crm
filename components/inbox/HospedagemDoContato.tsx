"use client";

import { useQuery } from "@tanstack/react-query";
import Link from "next/link";

import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { useCapacidadesLigadas } from "@/hooks/auth/AuthProvider";
import { useT } from "@/hooks/i18n/useT";
import { apiClient } from "@/lib/api/client";
import { ApiError } from "@/lib/api/types";
import type { StatusCanonico } from "@/lib/hotelaria/contrato";
import { diaEMes } from "@/lib/hotelaria/datas-na-tela";
import { ArrowRight } from "@/lib/ui/icons";

import { SecaoDoPainel } from "./SecaoDoPainel";

/**
 * "Hospedagem" — as estadias do contato na lateral da conversa (T7 do módulo
 * opcional Hotelaria, docs/superpowers/plans/2026-12-03-hotelaria.md).
 *
 * Quem atende quer saber, sem sair da conversa, se a pessoa está hospedada, em
 * que hotel e quarto, e quando chega ou sai. O bloco lê a API de reservas
 * (`contato_id`, da mais recente para a mais antiga, 10 no máximo), que já
 * traz o nome do hotel.
 *
 * Empresa sem a capacidade `hotelaria` (módulo não instalado ou desligado nela)
 * não vê o bloco nem dispara a leitura: a lateral de quem não é hotel continua
 * a mesma de antes. Um 404 da API (desligaram a hotelaria com a tela aberta)
 * também esconde o bloco; qualquer outra falha diz que falhou — nunca vira
 * "nenhuma reserva".
 */

type ReservaDoContato = {
  id: string;
  propriedade_nome: string | null;
  status: StatusCanonico;
  chegada: string;
  saida: string;
  quarto: string | null;
};

const FRASE_DO_STATUS: Record<StatusCanonico, string> = {
  pendente: "Reserva pendente em {hotel}",
  confirmada: "Reserva confirmada em {hotel}",
  hospedada: "Hospedado em {hotel}",
  finalizada: "Esteve em {hotel}",
  cancelada: "Reserva cancelada em {hotel}",
  nao_compareceu: "Não compareceu à reserva em {hotel}",
};

/**
 * Na lateral, o bloco é uma seção recolhível (`SecaoDoPainel`), com "Ver no
 * painel" na faixa do título, como no protótipo. A linha de baixo é a da
 * própria seção: escondido, o bloco não deixa traço solto.
 */
export function HospedagemDoContato({ contactId }: { contactId: string }) {
  const t = useT();
  const ligada = useCapacidadesLigadas().includes("hotelaria");

  const consulta = useQuery({
    queryKey: ["hotelaria", "reservas-do-contato", contactId],
    enabled: ligada,
    staleTime: 30_000,
    retry: false,
    queryFn: async (): Promise<ReservaDoContato[]> => {
      const res = await apiClient.get<{ data: ReservaDoContato[] }>(
        `/api/v1/hotelaria/reservas?contato_id=${encodeURIComponent(contactId)}&ordem=-chegada&limit=10`,
      );
      return res.data ?? [];
    },
  });

  if (!ligada) return null;
  if (consulta.error instanceof ApiError && consulta.error.status === 404) return null;

  return (
    <SecaoDoPainel
      id="hospedagem"
      testId="hospedagem-do-contato"
      titulo={t("Hospedagem")}
      acao={
        <Button asChild size="sm" variant="ghost" className="px-2 text-xs">
          <Link href="/app/hotelaria">
            {t("Ver no painel")}
            <ArrowRight size={12} className="ml-1" weight="regular" aria-hidden />
          </Link>
        </Button>
      }
    >
        {consulta.isPending ? (
          <Skeleton className="h-10 w-full" />
        ) : consulta.isError ? (
          <div className="space-y-1">
            <p className="text-xs text-error-fg">{t("Não consegui ler as reservas.")}</p>
            <Button size="sm" variant="outline" onClick={() => void consulta.refetch()}>
              {t("Tentar de novo")}
            </Button>
          </div>
        ) : consulta.data.length === 0 ? (
          <p className="text-xs text-muted-foreground">
            {t("Nenhuma reserva deste contato.")}
          </p>
        ) : (
          <ul className="space-y-1.5">
              {consulta.data.map((r) => {
                const partes = [
                  t(FRASE_DO_STATUS[r.status]).replace("{hotel}", r.propriedade_nome ?? t("hotel")),
                ];
                if (r.quarto) partes.push(t("quarto {quarto}").replace("{quarto}", r.quarto));
                partes.push(
                  t("{chegada} a {saida}")
                    .replace("{chegada}", diaEMes(r.chegada))
                    .replace("{saida}", diaEMes(r.saida)),
                );
                return (
                  <li
                    key={r.id}
                    data-testid={`hospedagem-${r.id}`}
                    data-status={r.status}
                    className="rounded-md border border-border p-2 text-xs"
                  >
                    {partes.join(" · ")}
                  </li>
                );
              })}
          </ul>
        )}
    </SecaoDoPainel>
  );
}
