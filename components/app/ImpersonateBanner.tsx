"use client";
import { useT } from "@/hooks/i18n/useT";
import { useEffect, useState, useSyncExternalStore } from "react";
import { flushSync } from "react-dom";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { useMarcaDaInstalacao } from "@/lib/branding/contexto";
import { Eye } from "@/lib/ui/icons";
import {
  AVISO,
  useOrganizationTransition,
} from "@/components/shell/OrganizationTransitionProvider";

const assinarHidratacao = () => () => {};
const hidratadoNoCliente = () => true;
const hidratadoNoServidor = () => false;

export interface ImpersonatingInfo {
  agencyId?: string;
  tenantId: string;
  tenantName: string;
  expiresAt: string;
  accessMode?: "full" | "support_readonly";
}
export function notifySupportTransition() {
  const carimbo = String(Date.now());
  localStorage.setItem(AVISO, carimbo);
  // Por aba: o documento que esta aba abre em seguida reconhece o próprio aviso.
  sessionStorage.setItem(AVISO, carimbo);
}
export function ImpersonateBanner({
  impersonating,
  ended = false,
}: {
  impersonating: ImpersonatingInfo | null;
  ended?: boolean;
}) {
  const t = useT();
  const marca = useMarcaDaInstalacao();
  const [busy, setBusy] = useState(false);
  const hidratado = useSyncExternalStore(assinarHidratacao, hidratadoNoCliente, hidratadoNoServidor);
  const transition = useOrganizationTransition();
  useEffect(() => {
    if (!impersonating || ended) return;
    const timer = setTimeout(
      () => {
        transition.begin("Acompanhamento encerrado. Confirmando acesso…");
        window.location.assign("/support-ended");
      },
      Math.max(0, new Date(impersonating.expiresAt).getTime() - Date.now()),
    );
    return () => clearTimeout(timer);
  }, [impersonating, ended, transition]);
  if (!impersonating) return null;
  async function handleEnd() {
    flushSync(() => {
      setBusy(true);
      transition.begin("Encerrando acompanhamento…");
    });
    try {
      const res = await fetch(
        impersonating?.agencyId
          ? "/api/v1/agencia/sessao/encerrar"
          : "/api/v1/admin/impersonate/end",
        { method: "POST" },
      );
      if (!res.ok) throw new Error(t("Não foi possível encerrar o acompanhamento. Tente novamente."));
      notifySupportTransition();
      window.location.assign(impersonating?.agencyId ? "/app/settings/organizacoes" : "/app/inbox");
    } catch (error) {
      transition.cancel();
      setBusy(false);
      toast.error(error instanceof Error ? error.message : "Falha de conexão.");
    }
  }
  // Desenho do protótipo (`#/estados`): tarja azul cheia, texto branco em
  // mono maiúsculo com o olho, e o botão de contorno na cor do texto.
  const frase = ended
    ? t("Acompanhamento encerrado")
    : impersonating.agencyId
      ? t("Agência administrando esta organização")
      : t("Suporte da {marca} acompanhando esta organização").replace("{marca}", marca.name);
  const modo = ended
    ? ""
    : impersonating.accessMode === "support_readonly"
      ? ` (${t("somente leitura")})`
      : ` (${t("edição permitida")})`;
  return (
    <div
      role="alert"
      className="flex flex-wrap items-center gap-2.5 bg-info px-4 py-1.5 font-mono text-[11px] font-semibold uppercase leading-snug tracking-[0.06em] text-white"
    >
      <Eye size={14} aria-hidden className="shrink-0" />
      <span>
        {frase}
        {modo}
        <span className="sr-only"> · {impersonating.tenantName}</span>
      </span>
      <Button
        size="sm"
        variant="outline"
        onClick={handleEnd}
        disabled={busy || !hidratado}
        className="ml-auto border-current font-sans normal-case tracking-normal text-white hover:bg-white/10 hover:text-white"
      >
        {impersonating.agencyId ? t("Voltar à agência") : t("Sair do acompanhamento")}
      </Button>
    </div>
  );
}
