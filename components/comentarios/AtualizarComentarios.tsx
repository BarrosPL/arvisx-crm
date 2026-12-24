"use client";
/**
 * O "Atualizar" do protótipo `#/comentarios`, no canto do título: relê as três
 * sub-telas (Para aprovar, Todos, Com a equipe), que leem todas sob a chave
 * `["social-comments", …]`.
 */
import { useIsFetching, useQueryClient } from "@tanstack/react-query";

import { Button } from "@/components/ui/button";
import { useT } from "@/hooks/i18n/useT";
import { ArrowsClockwise } from "@/lib/ui/icons";

export function AtualizarComentarios() {
  const t = useT();
  const cache = useQueryClient();
  const lendo = useIsFetching({ queryKey: ["social-comments"] }) > 0;
  return (
    <Button
      variant="outline"
      disabled={lendo}
      onClick={() => void cache.invalidateQueries({ queryKey: ["social-comments"] })}
      data-testid="atualizar-comentarios"
    >
      <ArrowsClockwise size={16} aria-hidden />
      {t("Atualizar")}
    </Button>
  );
}
