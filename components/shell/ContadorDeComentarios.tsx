"use client";

import { useContagemDeSugestoes } from "@/hooks/comentarios/useContagemDeSugestoes";
import { useT } from "@/hooks/i18n/useT";
import { cn } from "@/lib/utils";

/**
 * Quantas sugestões do agente de comentários esperam aprovação — o número ao
 * lado de "Comentários" no menu (P3 da spec dos agentes de comentários).
 *
 * Conta `aguardando` e `vencida` (a fila "Para aprovar"), pela mesma rota que a
 * aba usa: as duas nunca divergem. Zero, erro e primeiro carregamento não
 * desenham nada (a regra do catálogo, ao lado do campo `contador`). O desenho é
 * o do `ContadorDeTarefas`.
 */
export function ContadorDeComentarios({ compacto }: { compacto: boolean }) {
  const t = useT();
  const aguardando = useContagemDeSugestoes();
  if (aguardando === 0) return null;
  const rotulo =
    aguardando === 1 ? t("1 sugestão do agente para aprovar") : `${aguardando} ${t("sugestões do agente para aprovar")}`;
  return (
    <span
      data-testid="contador-de-comentarios"
      aria-label={rotulo}
      title={rotulo}
      className={cn(
        "flex items-center justify-center text-[11px] leading-[18px] font-semibold tabular-nums",
        compacto
          ? "absolute top-1 right-1 h-2 w-2 rounded-full bg-error"
          : "ml-auto h-[18px] min-w-[18px] rounded-full px-[5px] text-center bg-error-bg text-error-fg",
      )}
    >
      {compacto ? null : aguardando}
    </span>
  );
}
