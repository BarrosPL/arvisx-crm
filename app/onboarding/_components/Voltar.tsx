"use client";

import { createContext, useContext, type ReactNode } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";

import { Button } from "@/components/ui/button";
import { useT } from "@/hooks/i18n/useT";

/**
 * O "Voltar" da linha de navegação de cada passo (protótipo `#/onboarding/*`:
 * fantasma, à esquerda, a partir do 2º passo). Os passos visíveis vêm do
 * layout — a mesma lista do indicador —, então o "anterior" pula o que esta
 * instalação não oferece (a loja desligada, por exemplo).
 */
const PassosVisiveis = createContext<string[]>([]);

export function PassosDoOnboarding({ segmentos, children }: { segmentos: string[]; children: ReactNode }) {
  return <PassosVisiveis.Provider value={segmentos}>{children}</PassosVisiveis.Provider>;
}

export function BotaoVoltar({ atual }: { atual: string }) {
  const t = useT();
  const segmentos = useContext(PassosVisiveis);
  const i = segmentos.indexOf(atual);
  // Primeiro passo (ou fora da lista): o espaço fica, para o resto da linha
  // seguir à direita.
  if (i <= 0) return <span />;
  return (
    <Button asChild variant="ghost">
      <Link href={`/onboarding/${segmentos[i - 1]}`}>{t("Voltar")}</Link>
    </Button>
  );
}

/**
 * O nome da organização e o indicador ficam só nos passos: a tela final
 * (protótipo `#/onboarding/pronto`) é o quadro com título, sem os dois.
 */
export function SoNosPassos({ children }: { children: ReactNode }) {
  const pathname = usePathname() ?? "";
  if (pathname.includes("/onboarding/done")) return null;
  return <>{children}</>;
}
