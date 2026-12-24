"use client";

import { Button } from "@/components/ui/button";
import { CartaoDoKit } from "@/components/ui/kit-do-prototipo";
import { IconeDoMenu } from "@/components/shell/IconeDoMenu";
import { useT } from "@/hooks/i18n/useT";
import { useIdioma } from "@/lib/i18n/IdiomaProvider";
import type { ExtensionOperationView } from "@/lib/extensions/view";
import { ehTrocaParaVersaoMenor } from "@/lib/extensions/versao";
import { ArrowsClockwise, X } from "@/lib/ui/icons";

import { organizacoesComElaAtiva, organizacoesDesativadas } from "./frases-de-versao";

const OPERATION_STATUS: Record<
  ExtensionOperationView["status"],
  { label: string; variant: "neutral" | "success" | "warning" | "error" }
> = {
  preparing: { label: "Preparando", variant: "warning" },
  completed: { label: "Concluída", variant: "success" },
  failed: { label: "Falhou", variant: "error" },
  cancelled: { label: "Cancelada", variant: "neutral" },
};

/** Título do recibo. `update` para uma versão menor não é "Atualização": é troca de versão. */
function operationTitle(operation: ExtensionOperationView, t: (texto: string) => string): string {
  switch (operation.kind) {
    case "catalog_admission":
      return t("Admissão de catálogo");
    case "install":
      return t("Instalação");
    case "update":
      return ehTrocaParaVersaoMenor(operation) ? t("Troca de versão") : t("Atualização");
    case "revert":
      return t("Troca desfeita");
    case "removal":
      return t("Remoção");
    case "configure":
      return t("Configuração");
    case "module_install":
      return t("Instalação de módulo");
    case "switch":
      return t("Interruptor do módulo");
  }
}

function operationSubject(operation: ExtensionOperationView, t: (texto: string) => string): string {
  // O recibo de módulo não tem editor: `name` é o nome do módulo, e `publisher` fica nulo.
  if (operation.kind === "module_install" && operation.name) return t("Módulo {nome}").replace("{nome}", operation.name);
  if (!operation.publisher || !operation.name) return t("Operação da plataforma");
  const identity = `${operation.publisher}/${operation.name}`;
  const count = operation.organizations_affected;
  if ((operation.kind === "update" || operation.kind === "revert") && operation.from_version && operation.to_version) {
    const base = `${identity} ${operation.from_version} → ${operation.to_version}`;
    return count !== null ? `${base} · ${organizacoesComElaAtiva(t, count)}` : base;
  }
  const base = `${identity}${operation.version ? `@${operation.version}` : ""}`;
  return operation.kind === "removal" && count !== null
    ? `${base} · ${organizacoesDesativadas(t, count)}`
    : base;
}

export function ExtensionOperations({
  actorId,
  installBusy,
  operations,
  ocupado,
  actionsDisabled,
  onVerify,
  onCancel,
}: {
  /** Quem está vendo. Só o autor do pedido retoma uma preparação; qualquer responsável cancela. */
  actorId: string;
  /** O pedido desta aba para a mesma identidade ainda está em curso: retomar dispararia um segundo download. */
  installBusy: (operation: ExtensionOperationView) => boolean;
  operations: ExtensionOperationView[];
  /** Este alvo tem pedido desta aba em voo (ver `emVoo` na gestão). */
  ocupado: (alvo: string) => boolean;
  actionsDisabled: boolean;
  onVerify: (operation: ExtensionOperationView) => Promise<void>;
  onCancel: (operation: ExtensionOperationView) => Promise<void>;
}) {
  const t = useT();
  const locale = useIdioma();
  // `K.card("Atividade recente", …)` do protótipo: subtítulo e a `K.list` com
  // o recibo à esquerda, "Tipo · Alvo" no título e "quando · estado" embaixo.
  return (
    <CartaoDoKit
      aria-labelledby="extension-operations-title"
      titulo={<span id="extension-operations-title">{t("Atividade recente")}</span>}
      subtitulo={t("Este histórico é compartilhado entre abas e mostra o resultado confirmado.")}
    >
      <ul className="-mx-5 -mb-5 border-t border-border">
        {operations.map((operation) => {
          const status = OPERATION_STATUS[operation.status];
          const isUpdate = operation.kind === "update";
          const isDowngrade = isUpdate && ehTrocaParaVersaoMenor(operation);
          return (
            <li
              key={operation.id}
              className="border-b border-border px-5 py-3 last:border-b-0"
              data-testid={`extension-operation-${operation.id}`}
              title={operation.id}
            >
              <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <div className="flex min-w-0 items-start gap-3">
                  <span className="grid size-10 shrink-0 place-items-center rounded-md bg-surface-elevated text-text-muted">
                    <IconeDoMenu nome="receipt" />
                  </span>
                  <div className="min-w-0">
                  <p className="text-sm font-semibold break-words">
                    <span>{operationTitle(operation, t)}</span> · <span>{operationSubject(operation, t)}</span>
                  </p>
                  <p className="mt-0.5 text-[13px] text-text-subtle">
                    {new Date(operation.updated_at).toLocaleString(locale)} ·{" "}
                    <span data-estado={status.variant}>{t(status.label).toLocaleLowerCase(locale)}</span>
                  </p>
                  {operation.error_message ? (
                    <div className="mt-3 rounded-md bg-error-bg p-3 text-sm">
                      <p className="font-medium text-error-fg">{t(operation.error_message)}</p>
                      <p className="mt-1 text-xs text-muted-foreground">
                        {operation.kind === "install"
                          ? t("Confira o catálogo admitido e tente a instalação novamente.")
                          : isUpdate
                            ? t(
                                "A versão instalada continua a mesma. Confira o catálogo admitido e peça a troca de novo.",
                              )
                            : t("Revise o arquivo ou a configuração indicada e tente novamente.")}
                      </p>
                    </div>
                  ) : null}
                  </div>
                </div>
                {operation.status === "preparing" ? (
                  <div className="flex shrink-0 flex-col gap-2 sm:flex-row sm:items-start">
                    {operation.actor_id !== actorId ? (
                      <p
                        className="max-w-56 text-xs text-muted-foreground"
                        data-testid={`extension-operation-other-actor-${operation.id}`}
                      >
                        {t(
                          "Pedido de outro responsável pela instalação: só quem pediu pode retomar. Você pode cancelar.",
                        )}
                      </p>
                    ) : (
                    <Button
                      data-testid={`extension-operation-verify-${operation.id}`}
                      variant="outline"
                      size="sm"
                      disabled={
                        actionsDisabled ||
                        ocupado(`operation:${operation.id}`) ||
                        installBusy(operation)
                      }
                      onClick={() => void onVerify(operation)}
                    >
                      <ArrowsClockwise aria-hidden />
                      {isDowngrade
                        ? t("Verificar troca de versão")
                        : isUpdate
                          ? t("Verificar atualização")
                          : t("Verificar instalação")}
                    </Button>
                    )}
                    <Button
                      data-testid={`extension-operation-cancel-${operation.id}`}
                      variant="ghost"
                      size="sm"
                      disabled={actionsDisabled || ocupado(`cancel:${operation.id}`)}
                      onClick={() => void onCancel(operation)}
                    >
                      <X aria-hidden />
                      {isDowngrade
                        ? t("Cancelar troca de versão")
                        : isUpdate
                          ? t("Cancelar atualização")
                          : t("Cancelar preparação")}
                    </Button>
                  </div>
                ) : null}
              </div>
            </li>
          );
        })}
      </ul>
    </CartaoDoKit>
  );
}
