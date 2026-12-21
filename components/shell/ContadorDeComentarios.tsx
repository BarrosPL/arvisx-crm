"use client";

import { useContagemDeSugestoes } from "@/hooks/comentarios/useContagemDeSugestoes";
import { useT } from "@/hooks/i18n/useT";
import { cn } from "@/lib/utils";
import { SELO_DO_MENU, SELO_DO_MENU_COMPACTO } from "@/components/shell/selo-do-menu";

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
        compacto
          ? SELO_DO_MENU_COMPACTO
          : SELO_DO_MENU,
      )}
    >
      {compacto ? null : aguardando}
    </span>
  );
}
