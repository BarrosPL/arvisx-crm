"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";

import { showApiError } from "@/components/feedback/ApiErrorToast";
import { Button } from "@/components/ui/button";
import { useT } from "@/hooks/i18n/useT";
import { apiClient } from "@/lib/api/client";

/**
 * "Gerar agora" (manager+) e "Gerar e enviar" (admin) o relatório de um mês
 * fechado. Sem `mes`, o último mês fechado. A rota regera por cima.
 */
export function GerarRelatorioMensal({ mes, podeEnviar }: { mes?: string; podeEnviar: boolean }) {
  const t = useT();
  const router = useRouter();
  const [ocupado, setOcupado] = useState(false);

  async function gerar(enviar: boolean) {
    setOcupado(true);
    try {
      await apiClient.post("/api/v1/relatorio-mensal", { ...(mes ? { mes } : {}), ...(enviar ? { enviar: true } : {}) });
      toast.success(enviar ? t("Relatório gerado e enviado.") : t("Relatório gerado."));
      router.refresh();
    } catch (err) {
      showApiError(err);
    } finally {
      setOcupado(false);
    }
  }

  return (
    <div className="flex flex-wrap gap-2">
      <Button variant="outline" disabled={ocupado} onClick={() => void gerar(false)}>
        {mes ? t("Gerar de novo") : t("Gerar relatório do último mês")}
      </Button>
      {podeEnviar && (
        <Button disabled={ocupado} onClick={() => void gerar(true)}>
          {t("Gerar e enviar agora")}
        </Button>
      )}
    </div>
  );
}
