"use client";
import * as React from "react";
import Link from "next/link";
import { toast } from "sonner";
import { useQueryClient } from "@tanstack/react-query";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Switch } from "@/components/ui/switch";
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
import { Plus, Trash, PencilSimple, Copy } from "@/lib/ui/icons";
import { IconeDoMenu } from "@/components/shell/IconeDoMenu";
import { SeloDeAutoria } from "@/components/operacao/SeloDeAutoria";
import {
  useAutomationRules,
  useUpdateAutomationRule,
  useDeleteAutomationRule,
  useDuplicateAutomationRule,
  type AutomationRuleRow,
} from "@/hooks/webhooks/useAutomationRules";
import { TRIGGER_LABELS, type TriggerEvent } from "./labels";
import { RuleEditor } from "./RuleEditor";
import { useT } from "@/hooks/i18n/useT";

const RULES_QUERY_KEY = ["automation-rules"];
const DESIGNER_NOVA = "/app/webhooks/automacoes/nova";

function triggerLabel(trigger: string, t: (texto: string) => string): string {
  return t(TRIGGER_LABELS[trigger as TriggerEvent] ?? trigger);
}

export function RulesTab() {
  const t = useT();
  const { data, isLoading } = useAutomationRules();
  const update = useUpdateAutomationRule();
  const del = useDeleteAutomationRule();
  const duplicate = useDuplicateAutomationRule();
  const qc = useQueryClient();

  const [editorOpen, setEditorOpen] = React.useState(false);
  const [editing, setEditing] = React.useState<AutomationRuleRow | null>(null);
  const [deleting, setDeleting] = React.useState<AutomationRuleRow | null>(null);
  const [duplicandoId, setDuplicandoId] = React.useState<string | null>(null);

  const rules = data?.data ?? [];

  const toggleActive = (rule: AutomationRuleRow, checked: boolean) => {
    qc.setQueryData<{ data: AutomationRuleRow[] }>(RULES_QUERY_KEY, (old) =>
      old
        ? { data: old.data.map((r) => (r.id === rule.id ? { ...r, is_active: checked } : r)) }
        : old,
    );
    update.mutate(
      { id: rule.id, is_active: checked },
      {
        onSuccess: () => toast.success(checked ? t("Automação ligada.") : t("Automação pausada.")),
        onError: () => qc.invalidateQueries({ queryKey: RULES_QUERY_KEY }),
      },
    );
  };

  const openCreate = () => {
    setEditing(null);
    setEditorOpen(true);
  };

  const openEdit = (rule: AutomationRuleRow) => {
    setEditing(rule);
    setEditorOpen(true);
  };

  /**
   * Duplicar abre a CÓPIA no editor (#6019): o que o usuário quer depois do
   * clique é trocar a mensagem/o funil, e não caçar a cópia na lista. A recusa
   * da rota (etapa de perda sem motivo, fonte de outra empresa) sai pelo
   * `showApiError` do hook — o mesmo toast das outras mutações.
   */
  const duplicateRule = async (rule: AutomationRuleRow) => {
    setDuplicandoId(rule.id);
    try {
      const resposta = await duplicate.mutateAsync(rule.id);
      setEditing(resposta.data);
      setEditorOpen(true);
      toast.success(t("Automação duplicada — a cópia nasceu pausada."));
    } catch {
      /* showApiError já mostrou o toast */
    } finally {
      setDuplicandoId(null);
    }
  };

  if (isLoading) {
    return (
      <div className="space-y-4 pt-4" aria-busy="true">
        <Skeleton className="ml-auto h-10 w-72 max-w-full" />
        <div className="space-y-px overflow-hidden rounded-md border border-border">
          <Skeleton className="h-14 w-full rounded-none" />
          <Skeleton className="h-14 w-full rounded-none" />
          <Skeleton className="h-14 w-full rounded-none" />
        </div>
      </div>
    );
  }

  if (rules.length === 0) {
    // O vazio do protótipo: cartão com o título, a dica e as duas portas.
    return (
      <div className="pt-4">
        <section className="grid gap-3 rounded-md border border-border bg-surface p-5">
          <h3 className="font-display text-lg font-semibold leading-tight">
            {t("Crie sua primeira automação")}
          </h3>
          <p className="text-sm text-text-subtle">
            {t("Ex.: quando entrar um contato novo, enviar uma mensagem de boas-vindas.")}
          </p>
          <div className="flex flex-wrap gap-2">
            <Button onClick={openCreate}>
              <Plus /> {t("Nova automação")}
            </Button>
            {/* Fase 1 do designer: a mesma automação, montada no canvas. É link
                (não botão) para não colidir com quem procura "Nova automação". */}
            <Button asChild variant="outline">
              <Link href={DESIGNER_NOVA}>
                <IconeDoMenu nome="route" /> {t("Montar no designer")}
              </Link>
            </Button>
          </div>
        </section>
        <RuleEditor open={editorOpen} onOpenChange={setEditorOpen} rule={editing} />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-2 sm:flex-row sm:justify-end">
        <Button asChild variant="outline" size="sm" className="w-full sm:w-auto">
          <Link href={DESIGNER_NOVA}>
            <IconeDoMenu nome="route" /> {t("Montar no designer")}
          </Link>
        </Button>
        <Button onClick={openCreate} size="sm" className="w-full sm:w-auto">
          <Plus /> {t("Nova automação")}
        </Button>
      </div>
      {/* 2ª passada do visual: a tabela do protótipo `#/webhooks/automacoes` —
          Automação · Quando · Estado · Ações · (ligar, designer, editar,
          excluir). Cada linha é um bloco com `border-border` para os e2e que
          sobem do nome até a linha (`cardOf`). */}
      <div className="overflow-hidden rounded-md border border-border bg-surface" role="table" aria-label={t("Automações")}>
        <div
          role="row"
          className="hidden grid-cols-[minmax(0,286fr)_minmax(0,343fr)_6rem_8rem_11rem] gap-4 px-4 py-2.5 text-xs font-semibold text-text-subtle lg:grid"
        >
          <span role="columnheader">{t("Automação")}</span>
          <span role="columnheader">{t("Quando")}</span>
          <span role="columnheader">{t("Estado")}</span>
          <span role="columnheader">{t("Ações")}</span>
          <span role="columnheader" className="sr-only">{t("Ações da automação")}</span>
        </div>
        {rules.map((r) => (
          <div
            key={r.id}
            role="row"
            className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 gap-y-1 border-t border-border px-4 py-3 lg:py-3.5 max-lg:[&:nth-child(2)]:border-t-0 lg:grid-cols-[minmax(0,286fr)_minmax(0,343fr)_6rem_8rem_11rem]"
          >
            <div role="cell" className="min-w-0">
              <p className="truncate font-semibold">{r.name}</p>
              {/* Uma regra ligada roda sozinha para sempre: quem a ligou é parte
                  do estado dela, não um detalhe de auditoria. */}
              <SeloDeAutoria kind={r.last_change_actor_kind} em={r.last_change_at} />
            </div>
            <span role="cell" className="text-[13px] text-text-muted max-lg:col-span-2 max-lg:row-start-2">
              {triggerLabel(r.trigger_event, t)}
            </span>
            <span role="cell" className="max-lg:row-start-1 max-lg:col-start-2 max-lg:justify-self-end">
              <Badge variant={r.is_active ? "success" : "neutral"}>
                {r.is_active ? t("Ativa") : t("Pausada")}
              </Badge>
            </span>
            <span role="cell" className="text-sm tabular-nums text-text-muted max-lg:col-span-2">
              {r.actions.length} {r.actions.length === 1 ? t("ação") : t("ações")}
            </span>
            <div role="cell" className="flex items-center justify-end gap-1 max-lg:col-span-2 max-lg:justify-start">
              <Switch
                checked={r.is_active}
                disabled={update.isPending}
                onCheckedChange={(checked) => toggleActive(r, checked)}
                aria-label={`${r.is_active ? t("Pausar") : t("Ligar")} ${r.name}`}
              />
              <Button asChild variant="ghost" size="icon">
                <Link href={`/app/webhooks/automacoes/${r.id}`} aria-label={t("Abrir no designer")} title={t("Abrir no designer")}>
                  <IconeDoMenu nome="route" />
                </Link>
              </Button>
              <Button
                type="button"
                variant="ghost"
                size="icon"
                onClick={() => openEdit(r)}
                aria-label={t("Editar automação")}
                title={t("Editar automação")}
              >
                <PencilSimple />
              </Button>
              <Button
                type="button"
                variant="ghost"
                size="icon"
                onClick={() => void duplicateRule(r)}
                disabled={duplicandoId === r.id}
                aria-label={t("Duplicar automação")}
                title={t("Duplicar automação")}
              >
                <Copy />
              </Button>
              <Button
                type="button"
                variant="ghost"
                size="icon"
                onClick={() => setDeleting(r)}
                aria-label={t("Excluir automação")}
                title={t("Excluir automação")}
              >
                <Trash />
              </Button>
            </div>
          </div>
        ))}
      </div>

      <RuleEditor open={editorOpen} onOpenChange={setEditorOpen} rule={editing} />

      <AlertDialog open={!!deleting} onOpenChange={(o) => !o && setDeleting(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{t("Excluir esta automação?")}</AlertDialogTitle>
            <AlertDialogDescription>
              {deleting?.name} {t("para de rodar imediatamente. Essa ação não pode ser desfeita.")}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>{t("Cancelar")}</AlertDialogCancel>
            <AlertDialogAction
              onClick={async () => {
                if (!deleting) return;
                await del.mutateAsync(deleting.id);
                toast.success(t("Automação excluída."));
                setDeleting(null);
              }}
            >
              {t("Excluir")}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
