/**
 * AS TELAS DE TOPO QUE SE ABREM PELO "MAIS" DO CELULAR.
 *
 * No celular, o que não é uma das quatro abas (Conversas, Funil, Agenda,
 * Contatos) se abre pela tela "Mais" (`/app/mais`). No protótipo `mobile-novo`
 * essas telas têm o voltar para o Mais no cabeçalho (`MX.page({ back: '#/mais' })`;
 * `parentOf` em `assets/m-desk.js` cai em `#/mais` para toda tela de topo).
 *
 * Tela de topo = o endereço EXATO de um item do menu lateral, do hub de um grupo
 * ou do catálogo de destinos. Sub-telas (`/app/products/123`) têm a própria
 * barra com o voltar para a lista; as abas e suas irmãs não levam voltar.
 */
import { NAV_CATALOG } from "./catalogo";
import { MENU_LATERAL } from "./menu-lateral";

/** As rotas das abas da barra de baixo e das telas que acendem uma delas (`BarraInferior`). */
export const ROTAS_DAS_ABAS: readonly string[] = [
  "/app/inbox",
  "/app/kanban",
  "/app/agenda",
  "/app/contacts",
  "/app/companies",
  "/app/people",
];

export const HREF_DO_MAIS = "/app/mais";

let cache: Set<string> | null = null;
function telasDeTopo(): Set<string> {
  if (cache) return cache;
  const hrefs = [
    ...MENU_LATERAL.flatMap((g) => [...g.items.map((i) => i.href), ...(g.group.hub ? [g.group.hub.href] : [])]),
    ...NAV_CATALOG.map((d) => d.href),
  ].map((h) => h.split("?")[0]!);
  cache = new Set(hrefs.filter((h) => h !== "/app" && h !== HREF_DO_MAIS && !ROTAS_DAS_ABAS.includes(h)));
  return cache;
}

/** A tela é uma tela de topo aberta pelo "Mais" (e ganha o voltar para o Mais no celular)? */
export function ehTelaDeTopoDoMais(pathname: string | null | undefined): boolean {
  if (!pathname) return false;
  return telasDeTopo().has(pathname.replace(/\/+$/, ""));
}
