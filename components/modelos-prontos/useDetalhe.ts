"use client";
import { useCallback, useEffect, useState } from "react";

import { showApiError } from "@/components/feedback/ApiErrorToast";
import { apiClient } from "@/lib/api/client";
import type { ApiSuccess } from "@/lib/api/wrappers";
import { BASE_DA_API, type Detalhe } from "./dados";

/** Lê o modelo, a prévia contra a empresa e o registro. `recarregar` relê. */
export function useDetalhe(ramo: string) {
  const [detalhe, setDetalhe] = useState<Detalhe | null>(null);
  const [vez, setVez] = useState(0);
  const recarregar = useCallback(() => setVez((n) => n + 1), []);

  useEffect(() => {
    const controller = new AbortController();
    apiClient
      .get<ApiSuccess<Detalhe>>(`${BASE_DA_API}/${encodeURIComponent(ramo)}`, { signal: controller.signal })
      .then((res) => !controller.signal.aborted && setDetalhe(res.data))
      .catch((e: unknown) => !controller.signal.aborted && showApiError(e));
    return () => controller.abort();
  }, [ramo, vez]);

  return { detalhe, recarregar };
}
