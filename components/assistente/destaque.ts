/**
 * ACHAR NA TELA O QUE O VIX VAI MOSTRAR.
 *
 * Funções de DOM sem React, para terem teste. O Vix nunca clica: aqui só se
 * localiza o elemento (um botão pelo TEXTO que a pessoa lê, ou um item do menu
 * pelo endereço da tela) para o painel acender um anel em volta.
 *
 * O painel do próprio Vix é ignorado na busca: um botão "Criar novo" dentro da
 * conversa não pode roubar o anel do botão da tela.
 */

const SELETOR_DE_BOTAO = 'button, a[href], [role="button"]';
const SELETOR_DO_PAINEL = '[data-testid="vix-painel"]';

function normalizar(s: string): string {
  return s
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/\s+/g, " ")
    .trim()
    .toLowerCase();
}

function visivel(el: Element): boolean {
  if (el.closest(SELETOR_DO_PAINEL)) return false;
  if (el.closest("[hidden], [aria-hidden='true']")) return false;
  if (el instanceof HTMLButtonElement && el.disabled) return false;
  if (typeof el.getClientRects === "function" && el.getClientRects().length === 0) return false;
  const estilo = typeof getComputedStyle === "function" ? getComputedStyle(el) : null;
  return !estilo || (estilo.visibility !== "hidden" && estilo.display !== "none");
}

/** O botão ou link cujo texto visível é `texto` (já traduzido para o idioma da pessoa). */
export function acharBotaoPeloTexto(raiz: ParentNode, texto: string): HTMLElement | null {
  const alvo = normalizar(texto);
  if (alvo === "") return null;
  const candidatos = Array.from(raiz.querySelectorAll<HTMLElement>(SELETOR_DE_BOTAO)).filter(visivel);
  const exato = candidatos.find((el) => normalizar(el.textContent ?? "") === alvo);
  if (exato) return exato;
  // Botões com contador ou ícone com texto ("Importar CSV 3"): começa pelo texto procurado.
  return candidatos.find((el) => normalizar(el.textContent ?? "").startsWith(alvo)) ?? null;
}

/** O item do menu lateral que leva à tela `href`, se o grupo dele estiver aberto. */
export function acharItemDoMenu(raiz: ParentNode, href: string): HTMLElement | null {
  if (!/^\/app(\/[a-z0-9-]+)*$/.test(href)) return null;
  const links = Array.from(raiz.querySelectorAll<HTMLElement>(`a[href="${href}"]`)).filter(visivel);
  // O link do menu fica dentro de uma navegação ou de uma barra lateral; um link solto no meio da página não vale.
  return links.find((el) => el.closest("nav, aside")) ?? null;
}

export type AlvoDoDestaque =
  | { tipo: "menu"; href: string; nome: string }
  | { tipo: "botao"; texto: string; href: string };

/** A tela em que a pessoa está é a tela `href` (ou uma de dentro dela)? */
export function estaNaTela(pathname: string | null | undefined, href: string): boolean {
  if (!pathname) return false;
  return pathname === href || pathname.startsWith(`${href}/`);
}

export function acharAlvo(raiz: ParentNode, alvo: AlvoDoDestaque): HTMLElement | null {
  return alvo.tipo === "menu" ? acharItemDoMenu(raiz, alvo.href) : acharBotaoPeloTexto(raiz, alvo.texto);
}
