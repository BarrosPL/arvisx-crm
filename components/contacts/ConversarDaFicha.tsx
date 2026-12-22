"use client";

import Link from "next/link";

import { useConversaNovaComEscolhaDeCanal } from "@/components/channels/SeletorDeCanalParaConversa";
import { IconeDoMenu } from "@/components/shell/IconeDoMenu";
import { Button } from "@/components/ui/button";
import { useT } from "@/hooks/i18n/useT";

/**
 * O "Conversar" do cabeçalho da ficha (protótipo `#/contatos/c1`). Com conversa,
 * abre a do Inbox; sem conversa e com telefone, inicia uma pelo MESMO caminho da
 * lista de Contatos (`useConversaNovaComEscolhaDeCanal`, com o seletor de canal
 * quando há mais de um). Sem telefone e sem conversa, não aparece.
 *
 * Fidelidade (22/12): a faixa "Abrir conversa no Inbox" saiu do topo da ficha
 * (o protótipo não a tem). O que só ela dizia veio para cá: o número de
 * mensagens sem ler vai no botão, e a última mensagem é a dica dele.
 */
export function ConversarDaFicha({
  contactId,
  telefone,
  conversaId,
  naoLidas = 0,
  previa = null,
}: {
  contactId: string;
  telefone: string | null;
  conversaId: string | null;
  /** Mensagens sem ler na conversa (a do Inbox). */
  naoLidas?: number;
  /** A última mensagem da conversa, como no Inbox. */
  previa?: string | null;
}) {
  const t = useT();
  const { iniciarConversa, abrindo, seletor } = useConversaNovaComEscolhaDeCanal({
    aoAbrir: (conversationId) => {
      window.location.assign(`/app/inbox?id=${conversationId}`);
    },
  });

  if (conversaId) {
    return (
      <Button variant="primary" asChild>
        <Link
          href={`/app/inbox?id=${conversaId}`}
          data-testid="ficha-conversar"
          title={previa?.trim() || undefined}
        >
          <IconeDoMenu nome="inbox" />
          <span>{t("Conversar")}</span>
          {naoLidas > 0 && (
            // O número, não um ponto: "3 sem ler" e "12 sem ler" pedem urgências diferentes.
            <span
              className="rounded-full bg-cta-foreground/20 px-1.5 text-[11px] leading-[18px] font-semibold tabular-nums"
              aria-label={`${naoLidas} ${t("sem ler")}`}
            >
              {naoLidas}
            </span>
          )}
        </Link>
      </Button>
    );
  }
  if (!telefone) return null;
  return (
    <>
      <Button
        variant="primary"
        data-testid="ficha-conversar"
        disabled={abrindo}
        onClick={() => void iniciarConversa({ contact_id: contactId, phone_number: telefone })}
      >
        <IconeDoMenu nome="inbox" />
        <span>{t("Conversar")}</span>
      </Button>
      {seletor}
    </>
  );
}
