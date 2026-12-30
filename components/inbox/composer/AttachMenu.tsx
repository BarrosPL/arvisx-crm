"use client";
import { useRef } from "react";
import { useT } from "@/hooks/i18n/useT";

import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Button } from "@/components/ui/button";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import { Clock, CurrencyDollar, FileText, ImageSquare, Paperclip, Storefront, UserCircle } from "@/lib/ui/icons";

/**
 * O item do menu "Anexar", do jeito do `.menu__item` do protótipo: ícone em
 * tinta apagada, 38px de alvo no computador e 44px no toque.
 */
const ITEM =
  "flex min-h-11 w-full items-center gap-2.5 rounded-sm px-2.5 text-left text-sm text-text hover:bg-surface-elevated focus-visible:bg-surface-elevated focus-visible:outline-hidden lg:min-h-[38px]";

interface Props {
  disabled?: boolean;
  /**
   * A ESCOLHA inteira, não o primeiro arquivo (#4364).
   *
   * O operador pode selecionar vários de uma vez no mesmo gesto — e o arraste já
   * entregava lista à prévia desde a v1.95.0. Receber `File[]` aqui é o que faz
   * o botão cair na MESMA `escolherArquivos` do `onDrop`, sem caminho de envio
   * paralelo: prévia, limite de tamanho e retry continuam um só.
   */
  onPick: (files: File[]) => void;
  onPickContact?: () => void;
  onPickProduct?: () => void;
  /**
   * Abre as mensagens agendadas (#4131). Desde o design "Órbita" este item é a
   * ÚNICA porta, em qualquer largura: o ícone de calendário que ficava ao lado
   * do Enviar saiu, e a contagem de pendentes que ele mostrava veio para cá.
   */
  onAgendar?: () => void;
  /**
   * O número ao lado do item "Mensagens agendadas" (quantas esperam o horário).
   * Vem pronto de fora, como nó, porque quem consulta é o `MensagensAgendadas`;
   * só é montado quando o menu abre.
   */
  contagemDasAgendadas?: React.ReactNode;
  /** Cobrar o cliente desta conversa: só com a conta de recebimento conectada (ADR-0009). */
  onCobrar?: () => void;
}

/**
 * O clipe do composer (design "Órbita"): Fotos e vídeos / Documento / Contato /
 * Produto do catálogo / Mensagens agendadas — a ordem do menu "Anexar" do
 * protótipo. As mensagens agendadas moram aqui, e não num ícone solto ao lado
 * do Enviar: a caixa do protótipo tem só clipe, emoji, campo, microfone e Enviar.
 */
export function AttachMenu({
  disabled,
  onPick,
  onPickContact,
  onPickProduct,
  onAgendar,
  contagemDasAgendadas,
  onCobrar,
}: Props) {
  const t = useT();
  const mediaRef = useRef<HTMLInputElement | null>(null);
  const docRef = useRef<HTMLInputElement | null>(null);

  const handle = (e: React.ChangeEvent<HTMLInputElement>) => {
    // `Array.from` antes de esvaziar o input: `e.target.files` é uma lista VIVA,
    // e zerar o `value` logo abaixo a esvazia — a fila leria zero arquivo.
    const files = Array.from(e.target.files ?? []);
    if (files.length) onPick(files);
    e.target.value = ""; // permite re-selecionar o mesmo arquivo
  };

  return (
    <>
      {/* Provider LOCAL, como em MessageBubble.tsx: o painel do inbox não tem
          TooltipProvider ancestral e o Radix lança sem ele — o throw derruba a
          árvore inteira, não só a dica. Os wrappers (Provider/Tooltip/Trigger)
          não criam nó nenhum no DOM: quem entra na linha de ações continua
          sendo o mesmo botão size="icon", e a altura dela não muda. */}
      <TooltipProvider delayDuration={200}>
        <Popover>
          <Tooltip>
            <TooltipTrigger asChild>
              <PopoverTrigger asChild>
                <Button
                  type="button"
                  size="icon"
                  variant="ghost"
                  className="shrink-0"
                  aria-label={t("Anexar")}
                  disabled={disabled}
                >
                  <Paperclip size={18} weight="regular" aria-hidden />
                </Button>
              </PopoverTrigger>
            </TooltipTrigger>
            <TooltipContent>{t("Anexar")}</TooltipContent>
          </Tooltip>
          <PopoverContent align="start" side="top" className="w-56 p-1.5">
            <button
              type="button"
              className={ITEM}
              onClick={() => mediaRef.current?.click()}
            >
              <ImageSquare size={18} className="text-text-subtle" aria-hidden />
              {t("Fotos e vídeos")}
            </button>
            <button
              type="button"
              className={ITEM}
              onClick={() => docRef.current?.click()}
            >
              <FileText size={18} className="text-text-subtle" aria-hidden />
              {t("Documento")}
            </button>
            {onPickContact && (
              <button
                type="button"
                className={ITEM}
                onClick={onPickContact}
              >
                <UserCircle size={18} className="text-text-subtle" aria-hidden />
                {t("Contato")}
              </button>
            )}
            {onPickProduct && (
              <button
                type="button"
                className={ITEM}
                onClick={onPickProduct}
              >
                <Storefront size={18} className="text-text-subtle" aria-hidden />
                {t("Produto do catálogo")}
              </button>
            )}
            {onCobrar && (
              <button
                type="button"
                className={ITEM}
                onClick={onCobrar}
              >
                <CurrencyDollar size={18} className="text-text-subtle" aria-hidden />
                {t("Cobrar")}
              </button>
            )}
            {onAgendar && (
              <button
                type="button"
                className={ITEM}
                onClick={onAgendar}
              >
                <Clock size={18} className="text-text-subtle" aria-hidden />
                {t("Mensagens agendadas")}
                {contagemDasAgendadas}
              </button>
            )}
          </PopoverContent>
        </Popover>
      </TooltipProvider>
      {/* Os inputs vivem FORA do PopoverContent: o Radix desmonta o conteúdo do
          popover ao fechar, e um input desmontado no meio do clique perde o
          file picker ("nada acontece"). Aqui os refs seguem válidos após o
          fechamento — o .click() síncrono no onClick preserva o user-gesture. */}
      {/* `multiple` nos DOIS: o operador manda vários PDFs (ou várias fotos) de
          uma vez, como já faz arrastando. Sem ele o seletor do sistema só deixa
          marcar um arquivo, e o resto do caminho — lista, prévia, envio em
          sequência — nunca é exercitado por este gesto. */}
      <input
        ref={mediaRef}
        type="file"
        multiple
        accept="image/*,video/*"
        className="hidden"
        onChange={handle}
      />
      <input
        ref={docRef}
        type="file"
        multiple
        accept=".pdf,.doc,.docx,.xls,.xlsx,.ppt,.pptx,.txt,.csv,.zip,.xml"
        className="hidden"
        onChange={handle}
      />
    </>
  );
}
