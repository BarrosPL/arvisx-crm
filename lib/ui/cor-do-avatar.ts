/**
 * COR DO AVATAR DO CONTATO — a bolinha com as iniciais tem cor própria, como no
 * protótipo aprovado (`.avatar` com `--_c`, frontend-novo/assets/ds.css).
 *
 * A cor sai do ID do contato, nunca do nome: o mesmo contato tem a mesma cor na
 * lista, no cabeçalho e no painel, e renomear não muda a cor. Sem ID (contato
 * anonimizado ou ainda carregando) fica o cinza neutro do tema — a função
 * devolve `null` e quem chama mantém a classe de sempre.
 *
 * As doze cores são tokens de `app/globals.css` (`--color-avatar-1..12`, letra
 * em `--color-avatar-fg`): a paleta é a do protótipo, todas escuras o bastante
 * para letra branca passar do contraste AA em 13px semibold. Aqui só se escolhe
 * QUAL delas; o valor mora no CSS.
 */
export const PALETA_DO_AVATAR = [
  "var(--color-avatar-1)",
  "var(--color-avatar-2)",
  "var(--color-avatar-3)",
  "var(--color-avatar-4)",
  "var(--color-avatar-5)",
  "var(--color-avatar-6)",
  "var(--color-avatar-7)",
  "var(--color-avatar-8)",
  "var(--color-avatar-9)",
  "var(--color-avatar-10)",
  "var(--color-avatar-11)",
  "var(--color-avatar-12)",
] as const;

export function corDoAvatar(id: string | null | undefined): string | null {
  if (!id) return null;
  let h = 0;
  for (let i = 0; i < id.length; i++) h = (h * 31 + id.charCodeAt(i)) >>> 0;
  return PALETA_DO_AVATAR[h % PALETA_DO_AVATAR.length] ?? null;
}

/** Estilo pronto para o `AvatarFallback`: fundo na cor do contato, letra do token. */
export function estiloDoAvatar(id: string | null | undefined): { backgroundColor: string; color: string } | undefined {
  const cor = corDoAvatar(id);
  return cor ? { backgroundColor: cor, color: "var(--color-avatar-fg)" } : undefined;
}
