"use client";

import { useQuery } from "@tanstack/react-query";
import { CircleAlert } from "lucide-react";
import Link from "next/link";

import { useAuth } from "@/hooks/auth/AuthProvider";
import { useT } from "@/hooks/i18n/useT";
import { rotuloDoProvedor } from "@/lib/ai/pontos/provedores";
import type { AvisoDeSaldoDaIa } from "@/lib/ai/saude-do-saldo";
import { apiClient } from "@/lib/api/client";
import { roleAtLeast } from "@/lib/auth/types";
import { cn } from "@/lib/utils";
import { AvisoFechavel } from "@/components/ui/AvisoFechavel";

export function SaldoDaIaBanner() {
  const t = useT();
  const { activeOrg } = useAuth();
  const podeVerAviso = Boolean(activeOrg && roleAtLeast(activeOrg.role, "agent"));
  const { data, isError, isPaused } = useQuery({
    queryKey: ["ai-credit-health", activeOrg?.orgId],
    enabled: podeVerAviso,
    staleTime: 30_000,
    refetchInterval: 60_000,
    retry: false,
    queryFn: async () =>
      (await apiClient.get<{ data: { orgId: string; avisos: AvisoDeSaldoDaIa[] } }>("/api/v1/ai/credit-health")).data,
  });

  if (!activeOrg || !podeVerAviso || isError || isPaused
      || data?.orgId !== activeOrg.orgId || !data.avisos.length) return null;

  const nomes = data.avisos.map(({ provider }) => rotuloDoProvedor(provider) ?? provider);
  const provedores = [...data.avisos.map(({ provider }) => provider)].sort();
  const atendimento = data.avisos.some((aviso) => aviso.atendimento);
  const podeAbrirProvedores = roleAtLeast(activeOrg.role, "manager");
  const versao = `${provedores.join(",")}:${atendimento ? "atendimento" : "etapa"}`;

  return (
    <AvisoFechavel
      chave={`saldo-da-ia:${activeOrg.orgId}`}
      versao={versao}
      role="alert"
      className={cn(
        "border-b px-4 py-2 text-sm",
        atendimento
          ? "border-error-fg/30 bg-error-bg text-error-fg"
          : "border-warning-fg/30 bg-warning-bg text-warning-fg",
      )}
      conteudoClassName="flex-wrap justify-between gap-x-3 gap-y-1"
    >
      <div className="flex min-w-0 items-start gap-2">
        <CircleAlert aria-hidden className="mt-0.5 size-4 shrink-0" />
        <span className="break-words">
          <strong>{atendimento
            ? t("Saldo insuficiente para o atendimento automático")
            : t("Saldo insuficiente em uma etapa da IA")}</strong>
          {" ("}{nomes.join(", ")}{"). "}
          {atendimento && t("Enquanto isso, responda pelo Inbox.")}
          {" "}{podeAbrirProvedores
            ? t("Recarregue o saldo na conta do provedor.")
            : t("Avise quem administra o CRM.")}
        </span>
      </div>
      {podeAbrirProvedores && (
        <Link
          href="/app/ai/providers"
          className="rounded-sm border border-border-control bg-surface px-3 py-1 font-medium text-text hover:bg-surface-elevated max-md:inline-flex max-md:min-h-11 max-md:items-center"
        >
          {t("Ver provedores de IA")}
        </Link>
      )}
    </AvisoFechavel>
  );
}
