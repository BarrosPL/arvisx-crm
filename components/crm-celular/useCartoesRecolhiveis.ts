"use client";

import { useCallback, useEffect, useState } from "react";

/**
 * OS CARTÕES RECOLHÍVEIS das fichas no celular (protótipo `mobile-novo`,
 * `#/contatos/c1`, `#/funil/dossie/d1`): cada cartão mostra só o título e uma
 * seta; tocar no título abre e fecha. No computador nada muda.
 *
 * Por que aqui e não no cartão: os cartões das fichas são o `CartaoDoKit`
 * (`components/ui`, peça da casca) dentro de mais de dez componentes próprios
 * (Telefones, Links, Carteira…). Em vez de ensinar cada um a recolher, a tela
 * marca o seu corpo com este gancho, e ele trata todo `<section>` de primeiro
 * nível cujo cabeçalho tem um `<h2>`:
 *
 * - o `<h2>` vira o botão (papel `button`, foco, `aria-expanded`, Enter/Espaço);
 * - o cartão ganha `data-recolhida` e o CSS do corpo (`CLASSE_DOS_RECOLHIVEIS`)
 *   esconde tudo menos o cabeçalho; os botões do cabeçalho continuam à mão;
 * - o que já estava aberto ou fechado fica como está quando a tela re-renderiza;
 *   cartão que aparece depois (carregou agora) entra fechado.
 *
 * `abertos`: o `data-testid` dos cartões que nascem abertos (a Visão geral).
 * Devolve o `ref` para o elemento que contém os cartões.
 */
export const CLASSE_DOS_RECOLHIVEIS =
  "[&_[data-recolhida]>:not(:first-child)]:hidden! [&_[data-recolhivel]>:first-child]:cursor-pointer [&_[data-recolhivel]>:first-child_h2]:flex [&_[data-recolhivel]>:first-child_h2]:flex-1 [&_[data-recolhivel]>:first-child_h2]:items-center [&_[data-recolhivel]>:first-child_h2]:justify-between [&_[data-recolhivel]>:first-child_h2]:gap-3 [&_[data-recolhivel]>:first-child_h2]:after:size-2 [&_[data-recolhivel]>:first-child_h2]:after:shrink-0 [&_[data-recolhivel]>:first-child_h2]:after:rotate-45 [&_[data-recolhivel]>:first-child_h2]:after:border-r-2 [&_[data-recolhivel]>:first-child_h2]:after:border-b-2 [&_[data-recolhivel]>:first-child_h2]:after:border-text-muted [&_[data-recolhivel]>:first-child_h2]:after:content-[''] [&_[data-recolhivel]:not([data-recolhida])>:first-child_h2]:after:rotate-[225deg]";

function cabecalhoDe(cartao: Element): HTMLElement | null {
  const primeiro = cartao.firstElementChild;
  if (!primeiro) return null;
  if (primeiro.tagName === "H2") return null;
  return primeiro.querySelector(":scope > h2");
}

function alternar(cartao: HTMLElement) {
  const titulo = cabecalhoDe(cartao);
  const recolhida = cartao.hasAttribute("data-recolhida");
  if (recolhida) cartao.removeAttribute("data-recolhida");
  else cartao.setAttribute("data-recolhida", "");
  titulo?.setAttribute("aria-expanded", recolhida ? "true" : "false");
}

export function useCartoesRecolhiveis(
  ativo: boolean,
  abertos: string[] = [],
): (el: HTMLElement | null) => void {
  const [corpo, setCorpo] = useState<HTMLElement | null>(null);
  const ref = useCallback((el: HTMLElement | null) => setCorpo(el), []);
  const chaveDosAbertos = abertos.join("|");

  useEffect(() => {
    if (!ativo || !corpo) return;
    const abertosSet = new Set(chaveDosAbertos ? chaveDosAbertos.split("|") : []);
    corpo.classList.add(...CLASSE_DOS_RECOLHIVEIS.split(" "));

    const preparar = () => {
      corpo.querySelectorAll("section").forEach((cartao) => {
        if (cartao.hasAttribute("data-recolhivel")) return;
        if (
          cartao.parentElement?.closest("section") &&
          corpo.contains(cartao.parentElement.closest("section"))
        )
          return;
        const titulo = cabecalhoDe(cartao);
        if (!titulo) return;
        cartao.setAttribute("data-recolhivel", "");
        const aberto = abertosSet.has(cartao.getAttribute("data-testid") ?? "");
        if (!aberto) cartao.setAttribute("data-recolhida", "");
        titulo.setAttribute("role", "button");
        titulo.setAttribute("tabindex", "0");
        titulo.setAttribute("aria-expanded", aberto ? "true" : "false");
      });
    };
    preparar();
    const obs = new MutationObserver(preparar);
    obs.observe(corpo, { childList: true, subtree: true });

    const aoTocar = (e: MouseEvent) => {
      const alvo = e.target as HTMLElement | null;
      if (!alvo) return;
      const cabecalho = alvo.closest("[data-recolhivel] > :first-child");
      if (!cabecalho || !corpo.contains(cabecalho)) return;
      const interativo = alvo.closest("button, a, input, select, textarea, label, [role=menuitem]");
      if (interativo && cabecalho.contains(interativo)) return;
      alternar(cabecalho.parentElement as HTMLElement);
    };
    const aoTeclar = (e: KeyboardEvent) => {
      if (e.key !== "Enter" && e.key !== " ") return;
      const alvo = e.target as HTMLElement | null;
      if (alvo?.tagName !== "H2" || alvo.getAttribute("role") !== "button") return;
      const cartao = alvo.closest("[data-recolhivel]");
      if (!cartao || !corpo.contains(cartao)) return;
      e.preventDefault();
      alternar(cartao as HTMLElement);
    };
    corpo.addEventListener("click", aoTocar);
    corpo.addEventListener("keydown", aoTeclar);
    return () => {
      obs.disconnect();
      corpo.removeEventListener("click", aoTocar);
      corpo.removeEventListener("keydown", aoTeclar);
      corpo.classList.remove(...CLASSE_DOS_RECOLHIVEIS.split(" "));
      corpo.querySelectorAll("[data-recolhivel]").forEach((cartao) => {
        cartao.removeAttribute("data-recolhivel");
        cartao.removeAttribute("data-recolhida");
        const titulo = cabecalhoDe(cartao);
        titulo?.removeAttribute("role");
        titulo?.removeAttribute("tabindex");
        titulo?.removeAttribute("aria-expanded");
      });
    };
  }, [ativo, corpo, chaveDosAbertos]);

  return ref;
}
