"use client";

/**
 * Quantas sugestões do agente de comentários esperam alguém (P3 da spec
 * `docs/arvisx/specs/agente-de-comentarios.md`): o número do item
 * "Comentários" no menu, do atalho do Inbox e da aba "Para aprovar".
 *
 * Só gerente e administrador chegam à fila (a rota recusa o resto); para os
 * outros a consulta nem sai. A chave começa por `social-comments`, a mesma da
 * tela: aprovar ou descartar invalida o prefixo e o número cai na hora.
 * `refetchInterval` de 60 s, como os outros contadores do menu: a sugestão
 * nasce do agente, sem gesto de ninguém nesta aba.
 */
import { useQuery } from "@tanstack/react-query";

import { useAuth } from "@/hooks/auth/AuthProvider";
import { useConsultaDepoisDeMontar } from "@/hooks/ui/useDepoisDeMontar";
import { apiClient } from "@/lib/api/client";
import { roleAtLeast } from "@/lib/auth/types";

export const CHAVE_DA_CONTAGEM_DE_SUGESTOES = ["social-comments", "sugestoes", "contagem"] as const;

export function useContagemDeSugestoes(): number {
  const { activeOrg } = useAuth();
  const podeVer = roleAtLeast(activeOrg?.role, "manager");
  const habilitada = podeVer && !!activeOrg?.orgId;
  // O menu lê este número na casca, antes de a página hidratar: com o cache já
  // cheio, o primeiro render divergiria do HTML do servidor (React #418). A
  // marca de montagem é a mesma dos outros contadores (`useConsultaDepoisDeMontar`).
  const { data } = useConsultaDepoisDeMontar(
    useQuery({
      queryKey: [...CHAVE_DA_CONTAGEM_DE_SUGESTOES, activeOrg?.orgId ?? null],
      enabled: habilitada,
      refetchInterval: 60_000,
      queryFn: async () => {
        const r = await apiClient.get<{ data: { aguardando: number } }>("/api/v1/social-comments/sugestoes/contagem");
        return r.data.aguardando;
      },
    }),
    habilitada,
  );
  return podeVer ? (data ?? 0) : 0;
}
