"use client";

import { useSyncExternalStore } from "react";

/**
 * O CORTE DA CASCA, LIDO NO NAVEGADOR (design "Órbita", etapa 1b).
 *
 * De `lg` (1024px, o corte do protótipo: `@media (min-width: 1024px)` em
 * `assets/app.css`) para cima os controles globais — organização, busca, sino,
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
const CONSULTA = "(min-width: 64rem)";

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

const CONSULTA_DO_CELULAR = "(width < 48rem)";

function assinarCelular(aoMudar: () => void): () => void {
  if (typeof window === "undefined" || typeof window.matchMedia !== "function") return () => {};
  const mql = window.matchMedia(CONSULTA_DO_CELULAR);
  // Dublês de teste às vezes trazem só `matches`: sem assinatura, lê uma vez.
  if (typeof mql?.addEventListener !== "function") return () => {};
  mql.addEventListener("change", aoMudar);
  return () => mql.removeEventListener("change", aoMudar);
}

/**
 * A tela é de celular (abaixo do `md`, 768px)? Para peças que só EXISTEM no
 * celular e repetiriam o nome acessível de um controle do computador (ex.: o
 * ícone "Nota interna" dentro da caixa do composer). Sem `matchMedia` (jsdom,
 * servidor) responde `false`: a peça extra não nasce e nada muda para quem não
 * mede a tela.
 */
export function useTelaDeCelular(): boolean {
  return useSyncExternalStore(
    assinarCelular,
    () =>
      typeof window !== "undefined" &&
      typeof window.matchMedia === "function" &&
      window.matchMedia(CONSULTA_DO_CELULAR)?.matches === true,
    () => false,
  );
}
