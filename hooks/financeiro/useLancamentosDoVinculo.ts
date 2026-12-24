"use client";
import { useQuery } from "@tanstack/react-query";

import { apiClient } from "@/lib/api/client";
import { ApiError } from "@/lib/api/types";
import {
  parametrosDoVinculo,
  type LancamentoDoVinculo,
  type VinculoFinanceiro,
} from "@/lib/financeiro/resumo-do-vinculo";

/**
 * Os lançamentos ligados a um cliente ou negócio, pelo MESMO GET do
 * Faturamento (`/api/v1/financeiro/lancamentos?contact_id=|crm_lead_id=`).
 *
 * A chave começa por `"lancamentos"` de propósito: o Faturamento invalida
 * `["lancamentos"]` depois de lançar, pagar ou remover, e o bloco da ficha
 * acompanha sem uma segunda regra de invalidação.
 */
export function useLancamentosDoVinculo(vinculo: VinculoFinanceiro | null, habilitado = true) {
  const parametros = vinculo ? parametrosDoVinculo(vinculo) : null;
  return useQuery({
    queryKey: ["lancamentos", "vinculo", parametros],
    enabled: Boolean(parametros) && habilitado,
    staleTime: 30_000,
    // Recusa de acesso não melhora repetindo: o bloco some na hora.
    retry: (tentativas, erro) =>
      !(erro instanceof ApiError && (erro.status === 401 || erro.status === 403)) && tentativas < 2,
    queryFn: async (): Promise<LancamentoDoVinculo[]> => {
      const res = await apiClient.get<{ data: LancamentoDoVinculo[] }>(
        `/api/v1/financeiro/lancamentos?${parametros}`,
      );
      // Envelope tolerante: corpo sem `data` é lista vazia, não erro na ficha.
      return Array.isArray(res?.data) ? res.data : [];
    },
  });
}
