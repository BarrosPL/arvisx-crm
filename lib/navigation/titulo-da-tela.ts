/**
 * O TÍTULO DO CABEÇALHO DO CELULAR (`.mhead__title` do protótipo), quando a tela
 * não tem um `<h1>` para emprestar: o nome da seção pelo endereço.
 *
 * Ordem: os títulos fixos do protótipo (`TITLES` em `assets/app.js`), depois o
 * nome do item do menu lateral, depois o rótulo do catálogo — sempre o prefixo
 * mais longo que casa com o endereço.
 */
import { NAV_CATALOG } from "./catalogo";
import { MENU_LATERAL } from "./menu-lateral";

const DO_PROTOTIPO: Record<string, string> = {
  "/app/inbox": "Conversas",
  "/app/kanban": "Funil",
  "/app/contacts": "Contatos",
  "/app/agenda": "Agenda",
  "/app/proposals": "Propostas",
  "/app/ai": "Agentes de IA",
  "/app/connections": "Conexões",
  "/app/settings": "Configurações",
  "/app/mais": "Mais",
};

function casa(pathname: string, href: string): boolean {
  return pathname === href || pathname.startsWith(`${href}/`);
}

export function tituloDaTela(pathname: string): { label: string } | null {
  const doMenu: [string, string][] = MENU_LATERAL.flatMap((g) => g.items.map((i) => [i.href, i.label] as [string, string]));
  const doCatalogo: [string, string][] = NAV_CATALOG.map((d) => [d.href.split("?")[0]!, d.label]);
  // O item mais específico vence entre as três fontes; em empate, o protótipo.
  const candidatos: [string, string][] = [...Object.entries(DO_PROTOTIPO), ...doMenu, ...doCatalogo];
  let melhor: [string, string] | null = null;
  for (const par of candidatos) {
    if (casa(pathname, par[0]) && (!melhor || par[0].length > melhor[0].length)) melhor = par;
  }
  return melhor ? { label: melhor[1] } : null;
}
