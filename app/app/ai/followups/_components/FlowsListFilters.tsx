"use client";
import { Input } from "@/components/ui/input";
import { useT } from "@/hooks/i18n/useT";
import { MagnifyingGlass } from "@/lib/ui/icons";

interface Props {
  query: string;
  onQueryChange: (q: string) => void;
  /** A busca também casa com o gatilho (Follow-ups; não nos fluxos de atendimento, #4593). */
  buscaPeloGatilho?: boolean;
}

/**
 * Busca da lista de fluxos. O protótipo (`#/ia/followups`, `#/ia/fluxos`) tem só
 * a busca: o filtro por status passou para ela (o termo casa com o status da
 * linha — ver `FlowsList`).
 */
export function FlowsListFilters({ query, onQueryChange, buscaPeloGatilho = false }: Props) {
  const t = useT();
  return (
    <div className="relative w-full sm:w-[360px]">
      <MagnifyingGlass
        size={16}
        aria-hidden
        className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-text-subtle"
      />
      <Input
        placeholder={buscaPeloGatilho ? t("Buscar por nome ou gatilho…") : t("Buscar por nome…")}
        value={query}
        onChange={(e) => onQueryChange(e.target.value)}
        // O `K.search` do protótipo (mesmo visual da `BuscaDoKit` de components/ui), com o
        // nome acessível "Buscar fluxos" que os testes e o leitor de tela usam.
        className="h-10 rounded-sm border-transparent bg-surface-elevated pl-[38px] shadow-none placeholder:text-text-subtle hover:border-border-strong"
        aria-label={t("Buscar fluxos")}
      />
    </div>
  );
}
