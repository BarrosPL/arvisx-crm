"use client";
import { useState } from "react";

import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Card } from "@/components/ui/card";
import { useT } from "@/hooks/i18n/useT";
import type { OperacaoDoAgente } from "@/lib/comentarios/agentes/servidor";
import {
  CONFIRMACAO_DO_RESPONDER_SOZINHO,
  ROTULO_DA_AUTONOMIA,
  type TaxaDeAprovacao,
} from "@/lib/comentarios/agentes/tela";
import { AUTONOMIAS_DO_AGENTE, type AutonomiaDoAgente } from "@/lib/comentarios/agentes/vocabulario";
import { CircleNotch } from "@/lib/ui/icons";
import { cn } from "@/lib/utils";

import { useOperacao } from "./useOperacao";

const O_QUE_FAZ: Record<AutonomiaDoAgente, string> = {
  sugerir: "O agente sugere e a equipe aprova cada resposta na tela Comentários antes de sair.",
  sozinho: "O agente publica as respostas sem ninguém aprovar, nas conexões em Ativo.",
};

/**
 * Aba Autonomia (seção 9.1). "Responder sozinho" pede a confirmação com a frase
 * da spec e mostra a taxa de aprovação sem edição dos últimos 7 dias (P6: sem
 * trava, só o dado). Com "Responder sozinho", o motor executa as decisões
 * (entrega 6, `responderSozinho`) e a tela lembra o que isso quer dizer.
 */
export function AbaAutonomia({
  agentId,
  operacao: inicial,
  taxa,
  somenteLeitura,
}: {
  agentId: string;
  operacao: OperacaoDoAgente;
  taxa: TaxaDeAprovacao;
  somenteLeitura: boolean;
}) {
  const t = useT();
  const { operacao, salvando, salvar } = useOperacao(agentId, inicial);
  const [confirmando, setConfirmando] = useState(false);

  function escolher(a: AutonomiaDoAgente) {
    if (somenteLeitura || salvando || a === operacao.autonomia) return;
    if (a === "sozinho") setConfirmando(true);
    else void salvar({ autonomia: "sugerir" });
  }

  return (
    <div className="flex max-w-3xl flex-col gap-4">
      <div role="radiogroup" aria-label={t("Autonomia")} className="grid gap-3 md:grid-cols-2">
        {AUTONOMIAS_DO_AGENTE.map((a) => (
          <button
            key={a}
            type="button"
            role="radio"
            aria-checked={operacao.autonomia === a}
            data-testid={`autonomia-${a}`}
            disabled={somenteLeitura || salvando}
            onClick={() => escolher(a)}
            className={cn(
              "flex flex-col gap-1 rounded-lg border p-4 text-left transition-colors disabled:cursor-not-allowed",
              operacao.autonomia === a ? "border-accent bg-accent-soft" : "hover:bg-surface-elevated",
            )}
          >
            <span className="text-sm font-medium">{t(ROTULO_DA_AUTONOMIA[a])}</span>
            <span className="text-xs text-muted-foreground">{t(O_QUE_FAZ[a])}</span>
          </button>
        ))}
      </div>

      {operacao.autonomia === "sozinho" && (
        <p className="rounded-md border border-warning/40 bg-warning-bg p-3 text-sm" role="status">
          {t(
            "O agente está publicando sem aprovação. Nas conexões em Registrando, as respostas ficam só simuladas. Comentários que ele passar para a equipe ou ocultar aparecem na Central e em Comentários › Com a equipe.",
          )}
        </p>
      )}

      <Card className="flex flex-col gap-1 p-4" data-testid="taxa-de-aprovacao">
        <h2 className="text-sm font-medium">{t("Últimos 7 dias")}</h2>
        {taxa.percentual === null ? (
          <p className="text-sm text-muted-foreground">{t("Ainda não há sugestões revisadas pela equipe nos últimos 7 dias.")}</p>
        ) : (
          <>
            <p className="text-2xl font-semibold">{taxa.percentual}%</p>
            <p className="text-sm text-muted-foreground">
              {taxa.semEdicao} {t("de")} {taxa.revisadas} {t("sugestões revisadas foram aprovadas sem edição.")}{" "}
              {t("Editadas:")} {taxa.comEdicao}. {t("Descartadas:")} {taxa.descartadas}.
            </p>
          </>
        )}
      </Card>

      <AlertDialog open={confirmando} onOpenChange={(aberto) => !aberto && setConfirmando(false)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{t("Responder sozinho?")}</AlertDialogTitle>
            <AlertDialogDescription>{t(CONFIRMACAO_DO_RESPONDER_SOZINHO)}</AlertDialogDescription>
          </AlertDialogHeader>
          {taxa.percentual !== null && (
            <p className="text-sm text-muted-foreground">
              {t("Nos últimos 7 dias,")} {taxa.percentual}% {t("das sugestões revisadas foram aprovadas sem edição.")}
            </p>
          )}
          <AlertDialogFooter>
            <AlertDialogCancel disabled={salvando}>{t("Cancelar")}</AlertDialogCancel>
            <AlertDialogAction
              data-testid="confirmar-responder-sozinho"
              disabled={salvando}
              onClick={async (e) => {
                e.preventDefault();
                if (await salvar({ autonomia: "sozinho" })) setConfirmando(false);
              }}
            >
              {salvando && <CircleNotch size={14} className="mr-2 animate-spin" aria-hidden />}
              {t("Responder sozinho")}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
