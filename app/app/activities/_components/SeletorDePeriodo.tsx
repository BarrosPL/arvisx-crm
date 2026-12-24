"use client";

import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useT } from "@/hooks/i18n/useT";

export const PERIODOS = [7, 30, 90] as const;

/** O Período (7/30/90 dias) das duas abas de Atividades — o mesmo select de antes. */
export function SeletorDePeriodo({
  dias,
  aoMudar,
}: {
  dias: number;
  aoMudar: (dias: number) => void;
}) {
  const t = useT();
  return (
    <Select value={String(dias)} onValueChange={(v) => aoMudar(Number(v))}>
      <SelectTrigger
        className="w-auto min-w-[150px] gap-6 border-border-control lg:h-9"
        aria-label={t("Período")}
      >
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        {PERIODOS.map((p) => (
          <SelectItem key={p} value={String(p)}>
            {t("Últimos")} {p} {t("dias")}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}
