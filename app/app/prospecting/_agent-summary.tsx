"use client";

import type { ReactNode } from "react";
import { useT } from "@/hooks/i18n/useT";
import type { AgentChatDraft } from "@/lib/prospecting/agent-chat-schema";

export function AgentSetupSummary({
  draft,
  channel,
  pipeline,
  initialStage,
  qualifiedStage,
  children,
}: {
  draft: AgentChatDraft;
  channel?: string | null;
  pipeline?: string;
  initialStage?: string;
  qualifiedStage?: string;
  children?: ReactNode;
}) {
  const t = useT();
  const fields = [
    [t("Como vai abordar"), draft.instruction],
    [t("Quando qualificar"), draft.qualification],
    [t("Conexão de saída"), channel],
    [t("Funil"), pipeline],
    [t("Etapa inicial"), initialStage],
    [t("Etapa de qualificados"), qualifiedStage],
  ];
  const filled = fields.filter(([, value]) => !!value).length;
  // Protótipo: cartão "Resumo do agente", o andamento em negrito pequeno e as seis
  // definições em duas colunas.
  return (
    <section
      aria-label={t("Resumo do agente")}
      className="grid min-w-0 gap-3 rounded-md border border-border bg-surface p-4 text-[13px]"
    >
      <h3 className="font-display text-base font-[650]">{t("Resumo do agente")}</h3>
      <div>
        <b className="font-semibold">
          {filled === fields.length
            ? t("Pronto para testar e publicar")
            : t("Seu agente está tomando forma")}
        </b>
        <p className="break-words text-muted-foreground">{draft.name || t("Novo agente")}</p>
        <p className="text-muted-foreground">
          {filled} {t("de")} {fields.length} {t("definições preenchidas")}
        </p>
      </div>
      <dl className="grid gap-3 sm:grid-cols-2">
        {fields.map(([label, value]) => (
          <div key={label} className="min-w-0">
            <dt className="text-muted-foreground">{label}</dt>
            <dd className="mt-0.5 break-words whitespace-pre-wrap">
              {value || t("Vamos definir na conversa")}
            </dd>
          </div>
        ))}
      </dl>
      <p className="text-muted-foreground">
        {t("Permissões: consultar contatos e atualizar negócios no funil escolhido.")}
      </p>
      {children}
    </section>
  );
}
