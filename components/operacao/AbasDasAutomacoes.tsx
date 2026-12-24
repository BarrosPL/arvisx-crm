"use client";
/**
 * A faixa da área Automações com o número ao lado de "Fila", como o protótipo
 * (`#/webhooks`, "Fila 42"). O número é o total "Em andamento" da fila de
 * follow-ups — o mesmo filtro que a aba Fila abre por padrão — lido da rota
 * `/api/v1/ai/followups/queue` com uma linha só (`limit=1`).
 *
 * Sem permissão ou com a rota fora do ar, a aba fica sem número: um contador
 * não abre aviso de erro na tela de quem nem está olhando a fila.
 */
import { useQuery } from "@tanstack/react-query";

import { AbasDaArea } from "@/components/shell/AbasDaArea";
import type { FollowupQueuePage } from "@/hooks/followup/useFollowupQueue";
import { apiClient } from "@/lib/api/client";

const ABA_DA_FILA = "/app/automacoes/followups?aba=fila";

export function AbasDasAutomacoes() {
  const fila = useQuery({
    queryKey: ["followup", "queue", "contador-da-aba"],
    queryFn: () => apiClient.get<FollowupQueuePage>("/api/v1/ai/followups/queue?status=live&page=1&limit=1"),
    retry: false,
    staleTime: 30_000,
  });
  const total = fila.data?.meta?.total;
  return <AbasDaArea area="automacoes" contadores={{ [ABA_DA_FILA]: typeof total === "number" ? total : null }} />;
}
