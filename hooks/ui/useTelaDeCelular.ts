"use client";

import { useSyncExternalStore } from "react";

/**
 * A TELA DO CELULAR (abaixo de `lg`, 1024px), para as telas do CRM e de vendas
 * que no celular têm OUTRO desenho, e não só outra largura (protótipo
 * `mobile-novo`): o funil mostra uma etapa por vez, o menu do cartão vira folha
 * de baixo, a barra de filtros vira a folha "Filtrar leads".
 *
 * Por que perguntar e não esconder por CSS: montar os dois desenhos e esconder
 * um deixaria cada botão DUAS vezes no DOM (testids duplicados, que os e2e em
 * modo estrito reprovam) e duplicaria as consultas de cada cartão.
 *
 * A diferença para `useTelaLarga` (da casca) é o que vale quando não se sabe:
 * aqui, sem `matchMedia` (jsdom dos testes de unidade) e no servidor, a
 * resposta é "não é celular". O desenho do computador é o que os testes de
 * unidade das telas do CRM já descrevem, e o desktop aprovado não pode mudar.
 */
const CONSULTA = "(max-width: 63.98rem)";

function assinar(aoMudar: () => void): () => void {
  if (typeof window === "undefined" || typeof window.matchMedia !== "function") return () => {};
  const mql = window.matchMedia(CONSULTA);
  mql.addEventListener("change", aoMudar);
  return () => mql.removeEventListener("change", aoMudar);
}

function lerNoNavegador(): boolean {
  if (typeof window === "undefined" || typeof window.matchMedia !== "function") return false;
  return window.matchMedia(CONSULTA).matches;
}

function lerNoServidor(): boolean {
  return false;
}

export function useTelaDeCelular(): boolean {
  return useSyncExternalStore(assinar, lerNoNavegador, lerNoServidor);
}
