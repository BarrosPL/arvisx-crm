"use client";

import { useEffect, useState, type ReactNode } from "react";
import { usePathname } from "next/navigation";

import { BarraDaSubtela } from "@/components/shell/BarraDaSubtela";

/**
 * A barra da sub-tela (voltar + título) das subtelas de Configurações, só abaixo
 * de `lg` (a `BarraDaSubtela` não desenha nada no computador).
 *
 * Algumas subtelas não passam `titulo` ao `CabecalhoDaSubTela` porque o `_client`
 * delas desenha o próprio `<h1>`. Nelas o título da barra é o texto desse `<h1>`,
 * a mesma leitura do cabeçalho do celular (`TopBar`), que já esconde o `<h1>`
 * abaixo de `lg`.
 */
export function BarraDaSubtelaDeConfiguracoes({
  voltar,
  titulo,
}: {
  voltar: { href: string; rotulo: string };
  titulo?: ReactNode;
}) {
  const pathname = usePathname();
  const [doH1, setDoH1] = useState<string | null>(null);
  useEffect(() => {
    if (titulo != null) return;
    const main = document.querySelector('[data-casca="conteudo"] main') ?? document.body;
    const ler = () => setDoH1(main.querySelector("h1")?.textContent?.trim() || null);
    ler();
    const obs = new MutationObserver(ler);
    obs.observe(main, { childList: true, subtree: true, characterData: true });
    return () => obs.disconnect();
  }, [titulo, pathname]);
  return <BarraDaSubtela voltar={voltar} titulo={titulo ?? doH1 ?? ""} />;
}
