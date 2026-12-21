import type { ReactNode } from "react";

/** Cancela apenas o padding do AppShell para o canvas ocupar toda a área principal. */
export function CanvasPageFrame({ children }: { children: ReactNode }) {
  return (
    <div className="fundo-do-editor-canvas tela-cheia flex flex-col overflow-hidden">
      {children}
    </div>
  );
}
