"use client";
import { useEffect, useRef, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useT } from "@/hooks/i18n/useT";
import { PONTO_POR_ID } from "@/lib/ai/pontos/registro";

export interface UsageFiltersAgent {
  id: string;
  name: string;
}

interface Props {
  agents: UsageFiltersAgent[];
  /** Os `llm_calls.purpose` que aparecem no período — a lista vem do banco, nunca fixa. */
  kinds: string[];
  initial: {
    agent_id?: string;
    invocation_kind?: string;
    from?: string;
    to?: string;
  };
}

const ALL_AGENTS = "all";
const DEBOUNCE_MS = 300;

export function UsageFilters({ agents, kinds, initial }: Props) {
  const t = useT();
  const router = useRouter();
  const searchParams = useSearchParams();

  const [agentId, setAgentId] = useState<string>(initial.agent_id ?? ALL_AGENTS);
  const [kind, setKind] = useState<string>(initial.invocation_kind ?? "all");
  const [from, setFrom] = useState<string>(initial.from ?? "");
  const [to, setTo] = useState<string>(initial.to ?? "");

  // A lista era fixa e quase toda de nomes que `llm_calls.purpose` não tem
  // (`sentiment_check`, `embed_chunk`...): escolher um desses devolvia zero. O escolhido entra
  // mesmo fora do período, senão o gatilho fica em branco e esconde o filtro ativo.
  const kindOptions = [...new Set(kind === "all" ? kinds : [...kinds, kind])]
    .map((value) => {
      const ponto = PONTO_POR_ID.get(value);
      return { value, label: ponto ? t(ponto.rotulo) : value };
    })
    .sort((a, b) => a.label.localeCompare(b.label, "pt"));

  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const firstRunRef = useRef(true);

  useEffect(() => {
    if (firstRunRef.current) {
      firstRunRef.current = false;
      return;
    }
    if (timerRef.current) clearTimeout(timerRef.current);
    timerRef.current = setTimeout(() => {
      const sp = new URLSearchParams(searchParams.toString());
      const setOrDelete = (k: string, v: string | null | undefined) => {
        if (v && v !== "all" && v !== "") sp.set(k, v);
        else sp.delete(k);
      };
      setOrDelete("agent_id", agentId);
      setOrDelete("invocation_kind", kind);
      setOrDelete("from", from);
      setOrDelete("to", to);
      const qs = sp.toString();
      router.replace(qs ? `?${qs}` : "?", { scroll: false });
    }, DEBOUNCE_MS);
    return () => {
      if (timerRef.current) clearTimeout(timerRef.current);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [agentId, kind, from, to]);

  return (
    // Protótipo `#/ia/uso`: barra única — os dois seletores compactos (sem
    // rótulo visível; o nome fica para o leitor de tela) e as datas com "De" e
    // "Até" em cima.
    <div className="flex flex-wrap items-end gap-2">
      <div>
        <Label className="sr-only">{t("Agente")}</Label>
        <Select value={agentId} onValueChange={setAgentId}>
          <SelectTrigger className="w-auto min-w-[90px]" aria-label={t("Agente")}>
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value={ALL_AGENTS}>{t("Todos")}</SelectItem>
            {agents.map((a) => (
              <SelectItem key={a.id} value={a.id}>
                {a.name}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      <div>
        <Label className="sr-only">{t("Tipo de uso")}</Label>
        <Select value={kind} onValueChange={setKind}>
          <SelectTrigger className="w-auto min-w-[135px]" aria-label={t("Tipo de uso")}>
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">{t("Todos")}</SelectItem>
            {kindOptions.map((o) => (
              <SelectItem key={o.value} value={o.value}>
                {o.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      <div className="w-[152px] space-y-1">
        <Label htmlFor="usage-from" className="text-sm font-semibold">
          {t("De")}
        </Label>
        <Input
          id="usage-from"
          type="date"
          value={from}
          onChange={(e) => setFrom(e.target.value)}
        />
      </div>

      <div className="w-[152px] space-y-1">
        <Label htmlFor="usage-to" className="text-sm font-semibold">
          {t("Até")}
        </Label>
        <Input
          id="usage-to"
          type="date"
          value={to}
          onChange={(e) => setTo(e.target.value)}
        />
      </div>
    </div>
  );
}
