/**
 * COR DO AVATAR DO CONTATO — a bolinha com as iniciais tem cor própria, como no
 * protótipo aprovado (`.avatar` com `--_c`, frontend-novo/assets/ds.css).
 *
 * A cor sai do ID do contato, nunca do nome: o mesmo contato tem a mesma cor na
 * lista, no cabeçalho e no painel, e renomear não muda a cor. Sem ID (contato
 * anonimizado ou ainda carregando) fica o cinza neutro do tema — a função
 * devolve `null` e quem chama mantém a classe de sempre.
 *
 * A paleta é a do protótipo (cores dos contatos de exemplo, todas escuras o
 * bastante para letra branca passar do contraste AA em 13px semibold).
 */
export const PALETA_DO_AVATAR = [
  "#B14E3A",
  "#3F6E9C",
  "#8E4F8B",
  "#2F6B5E",
  "#7A5A2E",
  "#6A5A9E",
  "#2E7E86",
  "#9B6B1E",
  "#4F6286",
  "#A8475B",
  "#3D7F5A",
  "#3B5BA9",
] as const;

export function corDoAvatar(id: string | null | undefined): string | null {
  if (!id) return null;
  let h = 0;
  for (let i = 0; i < id.length; i++) h = (h * 31 + id.charCodeAt(i)) >>> 0;
  return PALETA_DO_AVATAR[h % PALETA_DO_AVATAR.length] ?? null;
}

/** Estilo pronto para o `AvatarFallback`: fundo na cor do contato, letra branca. */
export function estiloDoAvatar(id: string | null | undefined): { backgroundColor: string; color: string } | undefined {
  const cor = corDoAvatar(id);
  return cor ? { backgroundColor: cor, color: "#ffffff" } : undefined;
}
