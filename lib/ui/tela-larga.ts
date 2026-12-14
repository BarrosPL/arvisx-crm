"use client";

import { useSyncExternalStore } from "react";

/**
 * O CORTE DA CASCA, LIDO NO NAVEGADOR (design "Órbita", etapa 1b).
 *
 * De `md` (768px) para cima os controles globais — organização, busca, sino,
 * painel do módulo e menu do usuário — moram na coluna do menu, como no
 * protótipo; abaixo disso, no cabeçalho do celular. Esconder um dos dois por
 * CSS montaria cada controle DUAS vezes: `data-testid` duplicado (os e2e em
 * modo estrito reprovam), dois atalhos Ctrl K e duas consultas do sino. Por
 * isso a casca pergunta a largura aqui e monta cada controle num lugar só.
 *
 * Devolve `null` enquanto não sabe — no servidor e na hidratação. Quem consome
 * desenha um espaço reservado da mesma altura nesse estado, e a tela não pula
 * quando a resposta chega.
 *
 * Sem `matchMedia` (jsdom dos testes de unidade) a resposta é "estreita": é o
 * desenho que os testes do cabeçalho já descrevem.
 */
const CONSULTA = "(min-width: 48rem)";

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

function lerNoServidor(): boolean | null {
  return null;
}

export function useTelaLarga(): boolean | null {
  return useSyncExternalStore<boolean | null>(assinar, lerNoNavegador, lerNoServidor);
}
