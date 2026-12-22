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
 */
export function ConversarDaFicha({
  contactId,
  telefone,
  conversaId,
}: {
  contactId: string;
  telefone: string | null;
  conversaId: string | null;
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
        <Link href={`/app/inbox?id=${conversaId}`} data-testid="ficha-conversar">
          <IconeDoMenu nome="inbox" />
          <span>{t("Conversar")}</span>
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
