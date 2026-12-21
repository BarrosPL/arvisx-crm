"use client";
import { SourcesTab } from "./SourcesTab";
import { RulesTab } from "./RulesTab";
import { ActivityTab } from "./ActivityTab";
import { CapturasTab } from "./CapturasTab";

/**
 * As partes da tela de Webhooks que um endereço abre (`?aba=`). As abas em si
 * moram na faixa da área Automações (`AbasDaArea`, protótipo `#/automacoes`):
 * Automações · Webhooks (Receber dados) · Leads recebidos · Atividade.
 */
const ABAS = ["receber", "leads", "automacoes", "atividade"] as const;
export type AbaDosWebhooks = (typeof ABAS)[number];

export function WebhooksClient({ aba = "receber" }: { aba?: AbaDosWebhooks }) {
  return (
    <div className="flex-1">
      {aba === "leads" ? <CapturasTab /> : aba === "automacoes" ? <RulesTab /> : aba === "atividade" ? <ActivityTab /> : <SourcesTab />}
    </div>
  );
}
