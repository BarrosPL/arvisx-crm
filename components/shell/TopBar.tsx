"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState, type RefObject } from "react";

import { abrirOVix, useVixPresente } from "@/components/assistente/presenca";
import { useT } from "@/hooks/i18n/useT";
import { HREF_DO_MAIS, ehTelaDeTopoDoMais } from "@/lib/navigation/tela-de-topo-do-mais";
import { tituloDaTela } from "@/lib/navigation/titulo-da-tela";
import { useTelaLarga } from "@/lib/ui/tela-larga";
import { medirAjuste, type AjusteDoTitulo } from "@/lib/ui/titulo-que-cabe";
import { cn } from "@/lib/utils";

import { ALVO_DAS_ACOES_DO_TOPO, CLASSE_DO_BOTAO_DO_TOPO, OrbeDoVix } from "./AcoesDoTopo";
import { IconeDoMenu } from "./IconeDoMenu";
import { ALVO_DA_BARRA_DA_SUBTELA } from "./BarraDaSubtela";
import { ALVO_DO_TITULO_TROCAVEL } from "./titulo-trocavel";

import { AvisoDePropostaEmDestaque } from "./AvisoDePropostaEmDestaque";
import { SearchTrigger } from "./SearchTrigger";
import { RecadosNoCabecalho } from "@/components/recados/RecadosNoCabecalho";

/** Marca o `<h1>` da tela que o cabeçalho do celular está mostrando. */
const ATRIBUTO = "data-titulo-no-topo";

/**
 * Lê o título da tela: o primeiro `<h1>` do conteúdo (a tela de detalhe põe ali
 * o nome do registro) e, sem ele, o nome da seção pelo endereço. O `<h1>`
 * emprestado ganha `data-titulo-no-topo` e some da vista abaixo de `lg`
 * (app/globals.css), como o `.page__head` do protótipo: no celular o título
 * mora no cabeçalho. Continua na árvore de acessibilidade.
 */
function useTituloDaTela(ativo: boolean): {
  doH1: string | null;
  daSecao: { label: string } | null;
} {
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
 * O título encolhe quando a tela rola (`.top--scrolled` do protótipo
 * `mobile-novo`: 30px parado, 20px rolando, com o fio embaixo). Quem rola pode
 * ser o documento ou o `<main>` da casca; a escuta é na fase de captura, que é
 * onde o `scroll` de qualquer caixa passa pelo documento.
 */
function useRolou(ativo: boolean): boolean {
  const [rolou, setRolou] = useState(false);
  const pathname = usePathname();
  useEffect(() => {
    if (!ativo) return;
    setRolou(false);
    const main = document.querySelector<HTMLElement>('[data-casca="conteudo"] main');
    const ler = (e?: Event) => {
      const alvo = e?.target;
      if (alvo && alvo !== document && alvo !== main) return;
      const y = Math.max(window.scrollY, main?.scrollTop ?? 0);
      setRolou(y > 8);
    };
    document.addEventListener("scroll", ler, { capture: true, passive: true });
    return () => document.removeEventListener("scroll", ler, { capture: true });
  }, [ativo, pathname]);
  return rolou;
}

/**
 * O título cabe INTEIRO ao lado dos botões (`lib/ui/titulo-que-cabe.ts`): desce
 * do tamanho do desenho até 20px e, se ainda não couber, vai para duas linhas.
 * Remede quando a caixa muda de largura (os botões da tela entram por portal,
 * depois do primeiro desenho), quando o texto muda, quando a tela rola e quando
 * a fonte termina de carregar.
 */
function useAjusteDoTitulo(
  ativo: boolean,
  caixa: RefObject<HTMLDivElement | null>,
  texto: string,
  maior: number,
): AjusteDoTitulo {
  const [ajuste, setAjuste] = useState<AjusteDoTitulo>({ px: maior, duasLinhas: false });
  useEffect(() => {
    const el = caixa.current;
    if (!ativo || !el) return;
    let vivo = true;
    let quadro = 0;
    const medir = () => {
      quadro = 0;
      if (!vivo) return;
      const novo = medirAjuste(el, texto, maior);
      setAjuste((velho) => (velho.px === novo.px && velho.duasLinhas === novo.duasLinhas ? velho : novo));
    };
    medir();
    const obs = typeof ResizeObserver === "undefined" ? null : new ResizeObserver(() => {
      if (!quadro) quadro = requestAnimationFrame(medir);
    });
    obs?.observe(el);
    void document.fonts?.ready.then(() => vivo && medir());
    return () => {
      vivo = false;
      obs?.disconnect();
      if (quadro) cancelAnimationFrame(quadro);
    };
  }, [ativo, caixa, texto, maior]);
  return ativo ? ajuste : { px: maior, duasLinhas: false };
}

/**
 * O CABEÇALHO DO CELULAR, igual ao `.top` do protótipo `mobile-novo`
 * (`assets/m.css`, `m-refino.css`): o título da tela à esquerda (Familjen 650,
 * 30px, que encolhe para 20px quando a tela rola), os botões da própria tela e
 * o orbe do Vix à direita, em botões de 40px. Fundo `--color-bg`, sem fio até a
 * tela rolar. Some de `lg` para cima, onde o menu lateral assume.
 *
 * Os botões da tela entram pelo `<AcoesDoTopo>` (`components/shell/AcoesDoTopo.tsx`),
 * que os desenha aqui só no celular. A busca geral (a paleta, Ctrl K no
 * computador) fica no lugar deles quando a tela não traz botões próprios —
 * o celular não perde a busca que o menu lateral tem.
 *
 * O que morava aqui (organização, sino, menu da conta, idioma e tema) está na
 * tela "Mais", como no protótipo. O cartão de proposta em destaque continua
 * montado aqui em qualquer largura: é um portal flutuante no `body`.
 *
 * `recados`: o ícone de recados de quem mantém o sistema (só o dono da
 * instalação, decidido no servidor por `recadosNoCabecalho`). Entra ao lado da
 * busca; quem atende não vê ícone nem gaveta, e nada é pedido à rota. Na
 * tela larga (de `lg` para cima) este cabeçalho some e o ícone, com a gaveta,
 * mora no alto do menu lateral (`ControlesDoAltoDoMenu`): aqui ele só é
 * montado enquanto a tela não é larga, para existir uma vez só.
 */
export function TopBar({ recados = false }: { recados?: boolean }) {
  const t = useT();
  const telaLarga = useTelaLarga();
  const comControles = telaLarga === false;
  const titulo = useTituloDaTela(comControles);
  const rolou = useRolou(comControles);
  const vix = useVixPresente();
  // Tela de topo aberta pelo "Mais" (Cadências, Produtos, Chamadas…): o voltar
  // para o Mais à esquerda do título, como no protótipo (`MX.page({ back: '#/mais' })`).
  // Os botões da tela e a busca continuam no lugar: nenhuma função sai do topo.
  const voltarAoMais = ehTelaDeTopoDoMais(usePathname());
  const textoDoTitulo = titulo.doH1 ?? (titulo.daSecao ? t(titulo.daSecao.label) : "");
  const caixaDoTitulo = useRef<HTMLDivElement>(null);
  const ajuste = useAjusteDoTitulo(comControles, caixaDoTitulo, textoDoTitulo, rolou ? 20 : 30);
  return (
    <header
      className="folha-topo sticky top-[var(--faixas-de-cima,0px)] z-20 flex h-14 items-center gap-0 pt-1.5 pr-2 pl-4 transition-shadow duration-[220ms] data-rolou:shadow-[0_1px_0_var(--color-border)] lg:hidden"
      data-casca="topo"
      data-rolou={rolou ? "" : undefined}
    >
      {/* A barra da sub-tela (`BarraDaSubtela`) entra aqui e, com ela, o resto
          do cabeçalho some (regra em `app/globals.css`). */}
      <div className="contents" data-barra-da-subtela="" id={ALVO_DA_BARRA_DA_SUBTELA} />
      {voltarAoMais ? (
        <Link
          href={HREF_DO_MAIS}
          aria-label={t("Voltar para Mais")}
          className={cn(CLASSE_DO_BOTAO_DO_TOPO, "-ml-3 h-11 w-11 before:hidden")}
          data-testid="voltar-para-o-mais"
        >
          <IconeDoMenu nome="left" className="size-[22px]" />
        </Link>
      ) : null}
      {/* O título que se troca por um seletor (o "Financeiro ▾" do protótipo
          `financeiro/`): com ele dentro, o título e o voltar ao Mais saem
          (regra em `app/globals.css`), e a busca e o Vix ficam. */}
      <div className="contents" data-titulo-trocavel="" id={ALVO_DO_TITULO_TROCAVEL} />
      <div
        ref={caixaDoTitulo}
        className={cn(
          "min-w-0 flex-1 font-display leading-[1.05] font-[650] tracking-[-0.025em] text-text transition-[font-size] duration-[220ms] ease-[cubic-bezier(.2,.8,.2,1)]",
          // Duas linhas só quando nem no piso (20px) o nome cabe numa: o
          // cabeçalho tem 56px e duas linhas de 20px × 1,05 ocupam 42px.
          ajuste.duasLinhas ? "line-clamp-2 break-words" : "truncate",
          rolou ? "text-[20px]" : "text-[30px]",
        )}
        style={comControles ? { fontSize: `${ajuste.px}px` } : undefined}
        data-testid="titulo-do-topo"
        data-duas-linhas={ajuste.duasLinhas ? "" : undefined}
        aria-hidden
      >
        {textoDoTitulo || null}
      </div>
      <div className="flex shrink-0 items-center" data-testid="topo-busca">
        <div
          className="flex items-center empty:hidden"
          data-acoes-da-tela=""
          id={ALVO_DAS_ACOES_DO_TOPO}
        />
        {comControles ? (
          <span className="contents" data-busca-geral="">
            <SearchTrigger />
          </span>
        ) : null}
        {/* Montado aqui enquanto a tela não é larga (inclusive antes de a
            largura ser conhecida); na larga, o menu lateral o monta. A gaveta
            mora dentro dele, e a faixa de recado a abre nos dois lugares. */}
        {recados && telaLarga !== true ? <RecadosNoCabecalho /> : null}
        {comControles && vix ? (
          <button
            type="button"
            onClick={() => abrirOVix()}
            aria-label={t("Abrir o Vix, seu assistente")}
            className="relative grid h-11 w-11 cursor-pointer place-items-center rounded-full text-ouro-texto focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-hidden active:bg-surface-elevated"
            data-testid="orbe-do-topo"
          >
            <OrbeDoVix />
          </button>
        ) : null}
      </div>
      <AvisoDePropostaEmDestaque />
    </header>
  );
}
