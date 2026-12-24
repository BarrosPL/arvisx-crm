"use client";

import { useState } from "react";

import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { useT } from "@/hooks/i18n/useT";
import { useDuplicateFollowupFlow, useExportFollowupFlow } from "@/hooks/followup/useFollowupFlows";
import { Copy, DotsThree, DownloadSimple, PencilSimple, Trash } from "@/lib/ui/icons";
import { MenuDaLinhaNoCelular } from "@/components/area/MenuDaLinhaNoCelular";
import { DialogoDeExcluirFluxo } from "./DeleteFollowupFlowButton";
import { RenameFollowupFlowDialog } from "./RenameFollowupFlowDialog";

/**
 * Menu "⋯" da linha do fluxo (protótipo `#/ia/followups`): Renomear, Duplicar,
 * Exportar (.json) e, separado, Excluir. São as mesmas ações dos botões de antes
 * (os mesmos hooks e diálogos), só que no lugar que o protótipo mostra.
 */
export function MenuDoFluxo({ flowId, flowName, listHref }: { flowId: string; flowName: string; listHref: string }) {
  const t = useT();
  const duplicate = useDuplicateFollowupFlow();
  const exportar = useExportFollowupFlow();
  const [renomear, setRenomear] = useState(false);
  const [excluir, setExcluir] = useState(false);

  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button variant="ghost" size="icon" aria-label={t("Menu de ações")} data-testid="menu-do-fluxo" className="max-lg:hidden">
            <DotsThree size={18} weight="bold" aria-hidden />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end">
          <DropdownMenuItem data-testid="rename-followup-flow" onSelect={() => setRenomear(true)}>
            <PencilSimple size={14} aria-hidden className="mr-2" />
            {t("Renomear")}
          </DropdownMenuItem>
          <DropdownMenuItem disabled={duplicate.isPending} onSelect={() => duplicate.mutate(flowId)}>
            <Copy size={14} aria-hidden className="mr-2" />
            {t("Duplicar")}
          </DropdownMenuItem>
          <DropdownMenuItem disabled={exportar.isPending} onSelect={() => exportar.mutate(flowId)}>
            <DownloadSimple size={14} aria-hidden className="mr-2" />
            {t("Exportar (.json)")}
          </DropdownMenuItem>
          <DropdownMenuSeparator />
          <DropdownMenuItem
            className="text-destructive"
            data-testid="delete-followup-flow"
            onSelect={() => setExcluir(true)}
          >
            <Trash size={14} aria-hidden className="mr-2" />
            {t("Excluir")}
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
      {/* Celular (regra 621): o mesmo menu numa folha de baixo, mesmas funções. */}
      <MenuDaLinhaNoCelular
        testId="menu-do-fluxo-no-celular"
        titulo={flowName}
        opcoes={[
          { chave: "renomear", rotulo: t("Renomear"), icone: <PencilSimple size={20} aria-hidden />, aoEscolher: () => setRenomear(true) },
          { chave: "duplicar", rotulo: t("Duplicar"), icone: <Copy size={20} aria-hidden />, desabilitada: duplicate.isPending, aoEscolher: () => duplicate.mutate(flowId) },
          { chave: "exportar", rotulo: t("Exportar (.json)"), icone: <DownloadSimple size={20} aria-hidden />, desabilitada: exportar.isPending, aoEscolher: () => exportar.mutate(flowId) },
          { chave: "excluir", rotulo: t("Excluir"), icone: <Trash size={20} aria-hidden />, perigo: true, aoEscolher: () => setExcluir(true) },
        ]}
      />
      <RenameFollowupFlowDialog flowId={flowId} flowName={flowName} open={renomear} onOpenChange={setRenomear} />
      <DialogoDeExcluirFluxo
        flowId={flowId}
        flowName={flowName}
        open={excluir}
        onOpenChange={setExcluir}
        listHref={listHref}
      />
    </>
  );
}
