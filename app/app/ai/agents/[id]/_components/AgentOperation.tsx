"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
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
  // Protótipo `#/agentes/<id>`: cartão "Operação do agente" com os dois modos
  // em cartões de escolha (rádio). A troca grava na hora, como o seletor fazia.
  const opcoes = [
    { valor: "automatic", titulo: t("Automático"), texto: t("Responde sozinho") },
    { valor: "assisted", titulo: t("Assistido"), texto: t("A equipe revisa antes de enviar") },
  ] as const;
  return (
    <section
      className="flex flex-col gap-4 rounded-lg border border-border bg-card p-5"
      aria-label={t("Operação do agente")}
    >
      <div>
        <h2 className="text-base font-semibold">{t("Operação do agente")}</h2>
        <p className="text-sm text-muted-foreground">{t("Como ele envia as respostas.")}</p>
      </div>
      <fieldset className="m-0 flex min-w-0 flex-col gap-2 border-0 p-0" disabled={travado}>
        <legend className="mb-2 text-sm font-medium">{t("Modo de operação")}</legend>
        {opcoes.map((o) => (
          <label
            key={o.valor}
            className={
              "flex min-h-11 cursor-pointer items-start gap-3 rounded-md border px-4 py-3 has-[:disabled]:cursor-not-allowed " +
              (modo === o.valor ? "border-text bg-surface-elevated" : "border-border hover:border-border-strong")
            }
          >
            <input
              type="radio"
              name={`operacao-${agent.id}`}
              value={o.valor}
              checked={modo === o.valor}
              onChange={() => {
                setEscolhido({ base: doServidor, valor: o.valor });
                void change({ operation_mode: o.valor }).then((gravou) => {
                  if (!gravou) setEscolhido(null);
                });
              }}
              className="mt-1 size-4 accent-[var(--color-text)]"
            />
            <span>
              <span className="block text-sm font-semibold">{o.titulo}</span>
              <span className="block text-sm text-muted-foreground">{o.texto}</span>
            </span>
          </label>
        ))}
      </fieldset>
      <div className="flex flex-wrap items-center gap-3">
        <Button
          type="button"
          variant="outline"
          size="sm"
          disabled={readOnly || busy || !agent.published_version_id}
          onClick={() => change({ paused_at: agent.paused_at ? null : new Date().toISOString() })}
        >
          {t(agent.paused_at ? "Retomar automático" : "Pausar automático")}
        </Button>
        <p className="min-w-0 flex-1 text-xs text-muted-foreground">
          {t(
            agent.paused_at
              ? "Automático pausado. A versão publicada foi preservada e a assistência continua disponível."
              : "O modo assistido prepara sugestões na conversa. Só a aprovação humana autoriza o envio.",
          )}
        </p>
      </div>
    </section>
  );
}
