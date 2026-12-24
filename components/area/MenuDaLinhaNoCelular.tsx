"use client";
/**
 * O "…" DE LINHA E DE CARTÃO NO CELULAR (protótipo mobile-novo, regra 621 do
 * PARIDADE: "Menus '…' de linha e de cartão → Folha de ações").
 *
 * No computador a linha segue com o menu suspenso de sempre; no celular esse
 * menu sai da vista (`max-lg:hidden` no gatilho do desktop, por quem usa) e
 * este botão (`lg:hidden`) abre a folha de baixo com as MESMAS opções, cada
 * uma chamando a mesma função do item do menu suspenso.
 *
 * O nome acessível é "Mais ações" (o do protótipo), diferente do gatilho do
 * desktop, para os testes que procuram o menu do computador continuarem
 * achando um elemento só.
 *
 * O botão só NASCE quando a tela é sabidamente de celular (`useCelularDaCasca`):
 * no computador, no servidor e no jsdom dos testes de unidade (sem
 * `matchMedia`) nada é desenhado, e o HTML do desktop continua o de antes.
 */
const CONSULTA_DO_CELULAR_DA_CASCA = "(width < 64rem)";

function assinar(aoMudar: () => void): () => void {
  if (typeof window === "undefined" || typeof window.matchMedia !== "function") return () => {};
  const mql = window.matchMedia(CONSULTA_DO_CELULAR_DA_CASCA);
  if (typeof mql?.addEventListener !== "function") return () => {};
  mql.addEventListener("change", aoMudar);
  return () => mql.removeEventListener("change", aoMudar);
}

/**
 * A tela está abaixo do corte `lg` da casca? `false` no servidor, na
 * hidratação e sem `matchMedia` (jsdom): só responde `true` no navegador de
 * um celular. Serve para esconder POR ESTADO o gatilho do desktop quando uma
 * classe a mais mudaria um HTML vigiado byte a byte.
 */
export function useCelularDaCasca(): boolean {
  return useSyncExternalStore(
    assinar,
    () =>
      typeof window !== "undefined" &&
      typeof window.matchMedia === "function" &&
      window.matchMedia(CONSULTA_DO_CELULAR_DA_CASCA)?.matches === true,
    () => false,
  );
}
import { useState, useSyncExternalStore, type ReactNode } from "react";

import { FolhaDeOpcoes, type OpcaoDaFolha } from "@/components/area/FolhaDeOpcoes";
import { useT } from "@/hooks/i18n/useT";
import { DotsThree } from "@/lib/ui/icons";
import { cn } from "@/lib/utils";

export function MenuDaLinhaNoCelular({
  opcoes,
  titulo,
  rotulo,
  className,
  testId,
}: {
  opcoes: OpcaoDaFolha[];
  /** Título da folha (padrão: "Mais ações"). */
  titulo?: ReactNode;
  /** Nome acessível do botão (padrão: "Mais ações"). */
  rotulo?: string;
  className?: string;
  testId?: string;
}) {
  const t = useT();
  const celular = useCelularDaCasca();
  const [aberta, setAberta] = useState(false);
  if (!celular || opcoes.length === 0) return null;
  return (
    <>
      <button
        type="button"
        data-testid={testId}
        aria-label={rotulo ?? t("Mais ações")}
        onClick={() => setAberta(true)}
        className={cn(
          "inline-grid h-11 w-11 shrink-0 cursor-pointer place-items-center rounded-full border-0 bg-transparent text-text-muted active:bg-surface-elevated focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-hidden lg:hidden",
          className,
        )}
      >
        <DotsThree size={20} weight="bold" aria-hidden />
      </button>
      <FolhaDeOpcoes
        aberta={aberta}
        aoMudar={setAberta}
        titulo={titulo ?? t("Mais ações")}
        opcoes={opcoes}
        testId={testId ? `${testId}-folha` : undefined}
      />
    </>
  );
}
