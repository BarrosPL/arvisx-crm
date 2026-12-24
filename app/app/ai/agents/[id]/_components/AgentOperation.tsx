"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Pause, Play } from "@/lib/ui/icons";
import { useT } from "@/hooks/i18n/useT";
import { apiClient } from "@/lib/api/client";
import { showApiError } from "@/components/feedback/ApiErrorToast";
import type { AgentRow } from "@/hooks/ai/useAgent";
export function AgentOperation({ agent, readOnly }: { agent: AgentRow; readOnly?: boolean }) {
  const t = useT(),
    router = useRouter(),
    [busy, setBusy] = useState(false);
  async function change(body: Record<string, unknown>): Promise<boolean> {
    setBusy(true);
    try {
      await apiClient.patch(`/api/v1/ai/agents/${agent.id}`, body);
      router.refresh();
      return true;
    } catch (e) {
      showApiError(e);
      return false;
    } finally {
      setBusy(false);
    }
  }
  // O rádio marca na hora (otimista) e volta ao que o servidor diz se a gravação
  // falhar: preso ao `agent` vindo do servidor, ele só marcava depois do
  // `router.refresh()` — e o clique parecia não fazer nada.
  const doServidor = agent.operation_mode ?? "automatic";
  const [escolhido, setEscolhido] = useState<{ base: string; valor: string } | null>(null);
  const modo = escolhido && escolhido.base === doServidor ? escolhido.valor : doServidor;
  const travado = readOnly || busy;
  // Protótipo `#/agentes/<id>`: cartão "Operação do agente" com o seletor do
  // modo à esquerda e "Pausar automático" à direita; a frase embaixo. A troca
  // grava na hora.
  const opcoes = [
    { valor: "automatic", rotulo: t("Automático: responder com as regras do agente") },
    { valor: "assisted", rotulo: t("Assistido: revisar antes de enviar") },
  ] as const;
  return (
    <section
      className="flex flex-col gap-3 rounded-lg border border-border bg-card p-5"
      aria-label={t("Operação do agente")}
    >
      <div className="flex flex-wrap items-end justify-between gap-3">
        <label className="flex min-w-0 flex-col gap-2 text-sm font-semibold max-md:w-full">
          {t("Operação do agente")}
          <Select
            value={modo}
            disabled={travado}
            onValueChange={(valor) => {
              setEscolhido({ base: doServidor, valor });
              void change({ operation_mode: valor }).then((gravou) => {
                if (!gravou) setEscolhido(null);
              });
            }}
          >
            <SelectTrigger aria-label={t("Modo de operação")} className="w-full font-normal md:w-auto md:min-w-[366px]">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {opcoes.map((o) => (
                <SelectItem key={o.valor} value={o.valor}>
                  {o.rotulo}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </label>
        <Button
          type="button"
          variant="outline"
          size="sm"
          disabled={readOnly || busy || !agent.published_version_id}
          onClick={() => change({ paused_at: agent.paused_at ? null : new Date().toISOString() })}
        >
          {agent.paused_at ? <Play size={16} aria-hidden className="mr-2" /> : <Pause size={16} aria-hidden className="mr-2" />}
          {t(agent.paused_at ? "Retomar automático" : "Pausar automático")}
        </Button>
      </div>
      <p className="text-[13px] text-muted-foreground">
        {t(
          agent.paused_at
            ? "Automático pausado. A versão publicada foi preservada e a assistência continua disponível."
            : "O modo assistido prepara sugestões na conversa. Só a aprovação humana autoriza o envio.",
        )}
      </p>
    </section>
  );
}
