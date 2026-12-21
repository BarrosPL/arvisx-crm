"use client";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";

import { abrirOVix, useVixPresente } from "@/components/assistente/presenca";
import { useT } from "@/hooks/i18n/useT";
import { tituloDaTela } from "@/lib/navigation/titulo-da-tela";
import { useTelaLarga } from "@/lib/ui/tela-larga";

import { AvisoDePropostaEmDestaque } from "./AvisoDePropostaEmDestaque";
import { SearchTrigger } from "./SearchTrigger";

/** Marca o `<h1>` da tela que o cabeçalho do celular está mostrando. */
const ATRIBUTO = "data-titulo-no-topo";

/**
 * Lê o título da tela: o primeiro `<h1>` do conteúdo (a tela de detalhe põe ali
 * o nome do registro) e, sem ele, o nome da seção pelo endereço. O `<h1>`
 * emprestado ganha `data-titulo-no-topo` e some da vista abaixo de `lg`
 * (app/globals.css), como o `.page__head` do protótipo: no celular o título
 * mora no cabeçalho. Continua na árvore de acessibilidade.
 */
function useTituloDaTela(ativo: boolean): { doH1: string | null; daSecao: { label: string } | null } {
  const pathname = usePathname() ?? "";
  const [doH1, setDoH1] = useState<string | null>(null);
  useEffect(() => {
    if (!ativo || typeof document === "undefined") return;
    const main = document.querySelector('[data-casca="conteudo"] main');
    if (!main) return;
    let quadro = 0;
    const ler = () => {
      quadro = 0;
      const h1 = main.querySelector("h1");
      main.querySelectorAll(`[${ATRIBUTO}]`).forEach((el) => {
        if (el !== h1) el.removeAttribute(ATRIBUTO);
      });
      const texto = h1?.textContent?.trim() || null;
      if (h1 && texto) h1.setAttribute(ATRIBUTO, "");
      setDoH1(texto);
    };
    ler();
    const obs = new MutationObserver(() => {
      if (!quadro) quadro = requestAnimationFrame(ler);
    });
    obs.observe(main, { childList: true, subtree: true, characterData: true });
    return () => {
      obs.disconnect();
      if (quadro) cancelAnimationFrame(quadro);
    };
  }, [ativo, pathname]);
  return { doH1, daSecao: doH1 ? null : tituloDaTela(pathname) };
}

/**
 * O CABEÇALHO DO CELULAR, igual ao `.mhead` do protótipo (`assets/app.js`,
 * `mhead()`; `assets/app.css`): o título da tela à esquerda (Familjen 650,
 * 20px, uma linha com reticências), a busca e o orbe do Vix à direita. Fundo
 * `--color-bg` a 92% com desfoque e fio embaixo (`folha-topo`). Some de `lg`
 * para cima, onde o menu lateral assume.
 *
 * O que morava aqui (organização, sino, menu da conta, idioma e tema) foi para
 * a tela "Mais", como no protótipo. O cartão de proposta em destaque continua
 * montado aqui em qualquer largura: é um portal flutuante no `body`.
 */
export function TopBar() {
  const t = useT();
  const telaLarga = useTelaLarga();
  const comControles = telaLarga === false;
  const titulo = useTituloDaTela(comControles);
  const vix = useVixPresente();
  return (
    <header
      className="folha-topo sticky top-[var(--faixas-de-cima,0px)] z-20 flex min-h-14 items-center gap-1 border-b border-border py-1.5 pr-2 pl-4 lg:hidden"
      data-casca="topo"
    >
      <div
        className="min-w-0 flex-1 truncate font-display text-[clamp(17px,4.6vw,20px)] leading-[1.2] font-[650] text-text"
        data-testid="titulo-do-topo"
        aria-hidden
      >
        {titulo.doH1 ?? (titulo.daSecao ? t(titulo.daSecao.label) : null)}
      </div>
      <div className="flex shrink-0 items-center gap-1" data-testid="topo-busca">
        {comControles ? <SearchTrigger /> : null}
        {comControles && vix ? (
          <button
            type="button"
            onClick={() => abrirOVix()}
            aria-label={t("Abrir o Vix, seu assistente")}
            className="grid h-11 w-11 cursor-pointer place-items-center rounded-full focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-hidden"
            data-testid="orbe-do-topo"
          >
            <span className="orbe" aria-hidden>
              <span className="orbe__core" />
            </span>
          </button>
        ) : null}
      </div>
      <AvisoDePropostaEmDestaque />
    </header>
  );
}
