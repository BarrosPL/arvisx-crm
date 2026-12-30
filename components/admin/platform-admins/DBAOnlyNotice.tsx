"use client";
import { Info } from "@/lib/ui/icons";
import { useT } from "@/hooks/i18n/useT";

export function DBAOnlyNotice() {
  const t = useT();
  return (
    <div
      role="note"
      className="flex gap-3 rounded-lg border border-info-fg/30 bg-info-bg p-4 text-info-fg"
    >
      <Info size={20} className="mt-0.5 shrink-0 text-info-fg" aria-hidden />
      <div className="space-y-1">
        <p className="text-sm font-semibold">{t("Gestão de administradores da plataforma")}</p>
        <p className="text-sm leading-relaxed text-info-fg">
          {t(
            "Esta página é somente para consulta. Por segurança, incluir, alterar ou remover um administrador da plataforma é uma operação feita fora do painel, pelo responsável técnico da instalação.",
          )}
        </p>
      </div>
    </div>
  );
}
