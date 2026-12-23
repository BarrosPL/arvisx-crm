"use client";
/**
 * A AÇÃO PRINCIPAL DA PÁGINA NO RODAPÉ FIXO DO CELULAR (protótipo mobile-novo,
 * regra 616 do PARIDADE: "Ação principal no rodapé fixo"; `.pfoot` de
 * `m-desk.js`: o botão primário, e o par quando há um único botão irmão).
 *
 * Envolve o(s) botão(ões) que a tela já desenha no cabeçalho. No computador (e
 * no servidor, antes de saber a largura) eles ficam exatamente onde estão. No
 * celular, os MESMOS elementos são desenhados por portal no fim do `<main>` da
 * casca, dentro do `RodapeDoCelular` (preso ao fim da área que rola). Nada é
 * duplicado: é um botão só, que muda de lugar.
 *
 * `par`: dois botões lado a lado em partes iguais (secundário antes do
 * principal). Sem `par`, o botão único fica à direita, na largura do texto.
 */
import { useEffect, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";

import { RodapeDoCelular } from "@/components/area/RodapeDoCelular";
import { useTelaLarga } from "@/lib/ui/tela-larga";

export function AcaoPrincipalNoCelular({
  children,
  par = false,
  testId,
}: {
  children: ReactNode;
  par?: boolean;
  testId?: string;
}) {
  const telaLarga = useTelaLarga();
  const [alvo, setAlvo] = useState<HTMLElement | null>(null);
  useEffect(() => {
    if (telaLarga !== false) return setAlvo(null);
    setAlvo(document.querySelector<HTMLElement>("main"));
  }, [telaLarga]);
  if (!alvo) return <>{children}</>;
  return createPortal(
    <RodapeDoCelular
      testId={testId}
      className={par ? "max-lg:[&_a]:w-full max-lg:[&_button]:w-full" : "max-lg:justify-end max-lg:[&>*]:flex-none"}
    >
      {children}
    </RodapeDoCelular>,
    alvo,
  );
}
