"use client";
import { useT } from "@/hooks/i18n/useT";
import { Button } from "@/components/ui/button";
import { Sparkle } from "@/lib/ui/icons";
import { useDraftReply } from "@/hooks/inbox/useDraftReply";

interface Props {
  conversationId: string;
  onDraft: (text: string) => void;
  disabled?: boolean;
  className?: string;
}

/**
 * Onda 5.1: botão "Sugerir resposta" — gera rascunho via agente publicado, sem enviar.
 *
 * Design "Órbita": é o `btn--ghost btn--sm` com ✧ e TEXTO na ponta direita da
 * linha Responder | Nota interna, como no protótipo. Com o rótulo à vista a dica
 * (#3268) deixou de ter o que dizer: o nome acessível é o próprio texto.
 */
export function DraftReplyButton({ conversationId, onDraft, disabled, className }: Props) {
  const t = useT();
  const mutation = useDraftReply();

  return (
    <Button
      type="button"
      size="sm"
      variant="ghost"
      className={className}
      // O nome acessível é o MESMO texto que aparece no botão.
      aria-label={t("Sugerir resposta")}
      aria-busy={mutation.isPending}
      disabled={disabled || mutation.isPending}
      onClick={() => {
        mutation.mutate(conversationId, {
          onSuccess: (res) => onDraft(res.data.draft),
        });
      }}
    >
      <Sparkle size={16} weight={mutation.isPending ? "duotone" : "regular"} aria-hidden />
      <span>{t("Sugerir resposta")}</span>
    </Button>
  );
}
