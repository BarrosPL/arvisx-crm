"use client";

import { useState, useTransition } from "react";

import { decideRegistrationRequest } from "@/app/actions/registration/decide";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { useT } from "@/hooks/i18n/useT";
import { MENSAGEM_DA_RECUSA_DE_ESCRITA } from "@/lib/auth/recusa-de-escrita-de-admin";
import type { PedidoPendente } from "@/lib/auth/registration-requests";

const ERROS: Record<string, string> = {
  ...MENSAGEM_DA_RECUSA_DE_ESCRITA,
  not_found: "Este pedido já foi decidido.",
  account_unavailable: "A conta deste pedido não existe mais ou ainda não confirmou o e-mail.",
};

/**
 * A fila do modo `com_aprovacao` (migration 0383). Aprovar cria a empresa e
 * torna quem pediu administrador dela; recusar é final para aquela conta.
 * Depois da decisão a action revalida a página, e a linha some da lista.
 */
export function PedidosPendentes({ pedidos }: { pedidos: PedidoPendente[] }) {
  const t = useT();
  const [erro, setErro] = useState<string | null>(null);
  const [emCurso, startTransition] = useTransition();

  function decidir(requestId: string, decision: "approve" | "reject") {
    setErro(null);
    startTransition(async () => {
      const r = await decideRegistrationRequest({ requestId, decision });
      if (!r.ok) setErro(t(ERROS[r.error] ?? "Não deu para salvar. Tente de novo em instantes."));
    });
  }

  return (
    <Card className="flex flex-col gap-2.5 p-5">
      <div className="space-y-2 pb-1.5">
        <h2 className="font-display text-base leading-tight font-semibold">{t("Pedidos aguardando aprovação")}</h2>
        <p className="text-[13px] text-muted-foreground">
          {t("Aprovar cria a empresa e torna quem pediu administrador dela.")}
        </p>
      </div>
        {pedidos.length === 0 && (
          <p className="text-[13px] text-muted-foreground">{t("Nenhum pedido aguardando.")}</p>
        )}
        {pedidos.map((pedido) => (
          <div
            key={pedido.id}
            className="flex flex-wrap items-center justify-between gap-3 rounded-[10px] border border-border bg-surface px-4 py-3.5"
          >
            <div className="min-w-0 space-y-0.5">
              <p className="truncate text-sm font-semibold">{pedido.organizationName}</p>
              <p className="truncate text-[13px] text-muted-foreground">{pedido.email ?? "—"}</p>
            </div>
            <div className="flex gap-2">
              <Button
                variant="secondary"
                size="sm"
                disabled={emCurso}
                onClick={() => decidir(pedido.id, "reject")}
              >
                {t("Recusar")}
              </Button>
              <Button size="sm" disabled={emCurso} onClick={() => decidir(pedido.id, "approve")}>
                {t("Aprovar")}
              </Button>
            </div>
          </div>
        ))}
        {erro && (
          <p className="text-sm text-destructive" role="alert">
            {erro}
          </p>
        )}
    </Card>
  );
}
