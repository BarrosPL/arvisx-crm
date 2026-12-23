"use client";
/**
 * VersionHistory — timeline de versions com diff e revert (S-13.12).
 *
 * Cada linha: badge status + número + timestamps + ações:
 *   - "Diff": abre dialog comparando essa version contra a "outra ponta"
 *     (se essa for published → compara com latest draft; senão compara com
 *      published vigente. Fallback: a anterior na lista).
 *   - "Reverter": admin only, exclui draft da própria linha. Cria nova
 *     version-published clonada.
 */
import * as React from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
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
import { useT } from "@/hooks/i18n/useT";

import type { AgentVersionRow } from "@/hooks/ai/useAgentVersions";
import { revertToVersionAction } from "../_actions";
import { VersionDiff } from "./VersionDiff";

interface Props {
  agentId: string;
  versions: AgentVersionRow[];
  readOnly?: boolean;
}

const STATUS_VARIANT: Record<string, "default" | "secondary" | "destructive" | "outline"> = {
  draft: "secondary",
  published: "default",
  superseded: "outline",
  archived: "destructive",
};

/** Rótulo em pt-BR para passar por `t()` no render — a chave do dicionário é sempre pt-BR. */
const STATUS_LABEL_PT: Record<string, string> = {
  draft: "Rascunho",
  published: "Publicado",
  superseded: "Substituída",
  archived: "Arquivado",
};

function pickCounterpart(
  versions: AgentVersionRow[],
  target: AgentVersionRow,
): AgentVersionRow | null {
  if (target.status === "published") {
    const latestDraft = versions
      .filter((v) => v.status === "draft")
      .sort((a, b) => b.version_number - a.version_number)[0];
    if (latestDraft) return latestDraft;
  }
  const published = versions.find((v) => v.status === "published");
  if (published && published.id !== target.id) return published;
  // Fallback: a versão imediatamente anterior na lista cronológica.
  const sorted = [...versions].sort((a, b) => b.version_number - a.version_number);
  const idx = sorted.findIndex((v) => v.id === target.id);
  if (idx >= 0 && idx + 1 < sorted.length) return sorted[idx + 1] ?? null;
  return null;
}

export function VersionHistory({ agentId, versions, readOnly }: Props) {
  const t = useT();
  const router = useRouter();
  const [diffOpen, setDiffOpen] = React.useState(false);
  const [diffPair, setDiffPair] = React.useState<{
    a: AgentVersionRow;
    b: AgentVersionRow;
  } | null>(null);

  const [revertTarget, setRevertTarget] = React.useState<AgentVersionRow | null>(null);
  const [reverting, setReverting] = React.useState(false);

  const sorted = React.useMemo(
    () => [...versions].sort((a, b) => b.version_number - a.version_number),
    [versions],
  );

  if (sorted.length === 0) {
    return <p className="text-sm text-muted-foreground">{t("Nenhuma versão criada ainda.")}</p>;
  }

  function openDiff(target: AgentVersionRow) {
    const counterpart = pickCounterpart(sorted, target);
    if (!counterpart) {
      toast.info(t("Não há outra versão para comparar."));
      return;
    }
    // a = mais antiga, b = mais nova
    const [a, b] =
      target.version_number < counterpart.version_number
        ? [target, counterpart]
        : [counterpart, target];
    setDiffPair({ a, b });
    setDiffOpen(true);
  }

  async function handleRevert() {
    if (!revertTarget) return;
    setReverting(true);
    const targetNum = revertTarget.version_number;
    try {
      const res = await revertToVersionAction(agentId, revertTarget.id);
      if (!res.ok) {
        toast.error(res.message ?? `${t("Erro")}: ${res.error}`);
        return;
      }
      toast.success(
        `${t("Revertido para versão equivalente a v")}${targetNum}${t(" (publicada como v")}${res.data!.new_version_number}).`,
      );
      setRevertTarget(null);
      router.refresh();
    } finally {
      setReverting(false);
    }
  }

  return (
    <>
      {/* Celular (protótipo `#/agentes/<id>/historico`): as versões viram linhas
          de um cartão só (fio entre elas): "v8" à esquerda, a situação à direita,
          a linha de meta embaixo e Diff/Reverter lado a lado. Desktop igual. */}
      <ol className="flex flex-col gap-2 max-lg:gap-0">
        {sorted.map((v) => {
          const canRevert =
            !readOnly && v.status !== "draft" && v.status !== "archived";
          return (
            <li
              key={v.id}
              className="flex flex-wrap items-center gap-3 rounded-md border border-border/60 p-3 text-sm max-lg:grid max-lg:grid-cols-[minmax(0,1fr)_auto] max-lg:gap-x-3 max-lg:gap-y-0.5 max-lg:rounded-none max-lg:border-0 max-lg:border-b max-lg:px-0 max-lg:py-3 max-lg:last:border-b-0"
            >
              <Badge variant={STATUS_VARIANT[v.status] ?? "outline"} className="text-xs max-lg:order-2 max-lg:justify-self-end">
                {t(STATUS_LABEL_PT[v.status] ?? v.status)}
              </Badge>
              <span className="font-mono max-lg:order-1 max-lg:font-sans max-lg:text-[15px] max-lg:font-semibold">v{v.version_number}</span>
              <span className="text-xs text-muted-foreground max-lg:order-3 max-lg:col-span-2 max-lg:text-[13px]">
                {new Date(v.created_at).toLocaleString()}
              </span>
              <span className="font-mono text-xs text-muted-foreground max-lg:order-4 max-lg:col-span-2">
                {v.provider}/{v.model}
              </span>
              {v.published_at ? (
                <span className="text-xs text-muted-foreground max-lg:order-5 max-lg:col-span-2">
                  {t("publicada em")} {new Date(v.published_at).toLocaleString()}
                </span>
              ) : null}
              <div className="ml-auto flex gap-2 max-lg:order-6 max-lg:col-span-2 max-lg:mt-2 max-lg:ml-0 max-lg:grid max-lg:max-w-[260px] max-lg:grid-cols-2 max-lg:[&>button]:w-full">
                <Button variant="ghost" size="sm" onClick={() => openDiff(v)}>
                  {t("Diff")}
                </Button>
                {canRevert ? (
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => setRevertTarget(v)}
                  >
                    {t("Reverter")}
                  </Button>
                ) : null}
              </div>
            </li>
          );
        })}
      </ol>

      <Dialog open={diffOpen} onOpenChange={setDiffOpen}>
        <DialogContent className="max-w-3xl">
          <DialogHeader>
            <DialogTitle>
              {diffPair
                ? `${t("Diff v")}${diffPair.a.version_number}${t(" ↔ v")}${diffPair.b.version_number}`
                : t("Diff")}
            </DialogTitle>
          </DialogHeader>
          {diffPair ? <VersionDiff versionA={diffPair.a} versionB={diffPair.b} /> : null}
        </DialogContent>
      </Dialog>

      <AlertDialog
        open={revertTarget != null}
        onOpenChange={(o) => !o && setRevertTarget(null)}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              {t("Reverter para v")}{revertTarget?.version_number}?
            </AlertDialogTitle>
            <AlertDialogDescription>
              {t("Uma nova versão idêntica a v")}{revertTarget?.version_number}
              {t(" será criada e publicada imediatamente. A versão atualmente publicada vira superseded.")}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={reverting}>{t("Cancelar")}</AlertDialogCancel>
            <AlertDialogAction onClick={handleRevert} disabled={reverting}>
              {reverting ? t("Revertendo…") : t("Confirmar revert")}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
