"use client";
/**
 * A operação do agente (`agentes_de_comentarios`) na tela: o estado, e a
 * gravação com a revisão que a tela viu. 409 = outra pessoa salvou antes; a
 * frase da rota diz para recarregar.
 */
import { useRouter } from "next/navigation";
import { useState } from "react";
import { toast } from "sonner";

import { useT } from "@/hooks/i18n/useT";
import { apiClient } from "@/lib/api/client";
import type { OperacaoDoAgente } from "@/lib/comentarios/agentes/servidor";

import { fraseDoErro } from "./salvar";

export type MudancaNaOperacao = Partial<Omit<OperacaoDoAgente, "agent_id" | "revision">>;

export function useOperacao(agentId: string, inicial: OperacaoDoAgente) {
  const t = useT();
  const router = useRouter();
  const [operacao, setOperacao] = useState(inicial);
  const [salvando, setSalvando] = useState(false);

  async function salvar(mudanca: MudancaNaOperacao): Promise<boolean> {
    setSalvando(true);
    try {
      const r = await apiClient.patch<{ data: OperacaoDoAgente }>(`/api/v1/ai/agents/${agentId}/comentarios`, {
        ...mudanca,
        revision: operacao.revision,
      });
      setOperacao(r.data);
      toast.success(t("Salvo. Já vale para os próximos comentários."));
      router.refresh();
      return true;
    } catch (erro) {
      toast.error(fraseDoErro(erro, t("Não foi possível salvar. Tente de novo.")));
      return false;
    } finally {
      setSalvando(false);
    }
  }

  return { operacao, salvando, salvar };
}
