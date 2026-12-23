/**
 * O endereço de "Perdi acesso ao autenticador": a recuperação por código, levando
 * adiante o `next` de quem estava entrando. Um arquivo só porque dois lados o
 * montam — o formulário do 2º fator (`components/auth/MfaForm.tsx`) e a página
 * `/login/mfa`, que desenha o link abaixo do cartão (direção D · Simples).
 */
export function hrefDaRecuperacao(next?: string): string {
  return next ? `/login/recovery?next=${encodeURIComponent(next)}` : "/login/recovery";
}
