"use client";

/**
 * A LISTA VAZIA DE UMA ABA DO INBOX — o `empty()` do protótipo (`app.js`):
 * a arte da órbita (88px), o título, a frase e "Ver todas as conversas".
 *
 * Fila: "Ninguém esperando na fila" com o check. Fechadas e Arquivadas: "Nada
 * em <aba>" com a frase de cada uma. As outras abas usam "Nada em <aba>" com a
 * frase de sempre do Inbox (o protótipo não desenha vazio para elas). Em
 * "Todas" não há para onde mandar, então o botão não aparece.
 */
import { Button } from "@/components/ui/button";
import { useT } from "@/hooks/i18n/useT";

import type { InboxTab } from "./InboxFilters";

/** O `emptyArt(kind)` do protótipo, nos tokens do tema. */
export function ArteDoVazio({ tipo }: { tipo: "chat" | "check" | "search" }) {
  return (
    <svg viewBox="0 0 88 88" aria-hidden className="size-[88px]">
      <ellipse
        cx="44"
        cy="46"
        rx="36"
        ry="13"
        fill="none"
        stroke="var(--color-ouro)"
        strokeWidth="1.5"
        transform="rotate(-14 44 46)"
        strokeDasharray="150 30"
      />
      <circle cx="44" cy="44" r="18" fill="var(--color-surface-elevated)" stroke="var(--color-border-strong)" />
      <g
        transform="translate(32 32)"
        stroke="var(--color-text-muted)"
        fill="none"
        strokeWidth="1.6"
        strokeLinecap="round"
      >
        {tipo === "chat" ? (
          <path d="M3 5h18v11H10l-5 4V5Z" />
        ) : tipo === "search" ? (
          <>
            <circle cx="10" cy="10" r="6" />
            <path d="m15 15 5 5" />
          </>
        ) : (
          <path d="M5 12l5 5 9-10" />
        )}
      </g>
      <circle cx="78" cy="34" r="3" fill="var(--color-ouro)" />
    </svg>
  );
}

export function VazioDaAba({
  aba,
  onVerTodas,
}: {
  aba: InboxTab;
  onVerTodas?: () => void;
}) {
  const t = useT();
  // O nome da aba como nas abas (`INBOX_TABS`), um literal por ramo.
  const rotuloDaAba =
    aba === "ai"
      ? t("Automático")
      : aba === "mine"
        ? t("Minhas")
        : aba === "all"
          ? t("Todas")
          : aba === "closed"
            ? t("Fechadas")
            : aba === "archived"
              ? t("Arquivadas")
              : aba === "pessoal"
                ? t("Pessoal")
                : t("Fila");
  const titulo =
    aba === "unassigned"
      ? t("Ninguém esperando na fila")
      : t("Nada em {aba}").replace("{aba}", rotuloDaAba);
  const texto =
    aba === "unassigned"
      ? t("Quando um cliente precisar de alguém da equipe, a conversa aparece aqui.")
      : aba === "archived"
        ? t("Conversas arquivadas ficam guardadas aqui, com todo o histórico.")
        : aba === "closed"
          ? t("Conversas encerradas aparecem aqui e podem ser reabertas.")
          : t("Quando chegarem mensagens, elas aparecem aqui em tempo real.");
  return (
    <div className="grid w-full self-start justify-items-center gap-3 px-6 pt-14 pb-10 text-center" data-testid="vazio-da-aba">
      <ArteDoVazio tipo={aba === "unassigned" ? "check" : "chat"} />
      <h2 className="font-display text-lg leading-tight font-[650] text-text">{titulo}</h2>
      <p className="max-w-[340px] text-[15px] leading-[1.45] text-text-muted">{texto}</p>
      {onVerTodas && aba !== "all" ? (
        <div className="mt-2 flex flex-wrap justify-center gap-2">
          <Button type="button" variant="outline" onClick={onVerTodas}>
            {t("Ver todas as conversas")}
          </Button>
        </div>
      ) : null}
    </div>
  );
}
