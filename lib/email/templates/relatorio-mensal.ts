/**
 * O e-mail do relatório mensal ao cliente (migration 9856). Mesmo molde do
 * e-mail da cobrança (`./cobranca.ts`): estilo inline, tema claro sempre
 * (`marcaDaSaida`, nunca `MarcaResolvida`), nenhum asset externo além do logo
 * da marca. As linhas já chegam traduzidas e com "sem dado" onde faltou medida.
 */
import { NEUTROS_DE_SAIDA, type MarcaDeSaida } from "@/lib/branding/saida";
import type { Idioma } from "@/lib/i18n/idiomas";
import type { LinhaDoRelatorio } from "@/lib/relatorio-mensal/texto";

const ESCAPES: Record<string, string> = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" };
const escapar = (s: string) => s.replace(/[&<>"']/g, (c) => ESCAPES[c] ?? c);

export function buildEmailDoRelatorioMensal(o: {
  titulo: string;
  introducao: string;
  linhas: readonly LinhaDoRelatorio[];
  marca: MarcaDeSaida;
  botao: { rotulo: string; href: string };
  rodape: string;
  idioma: Idioma;
}): { subject: string; html: string; text: string } {
  const logo = o.marca.logoUrl
    ? `<p style="margin:0 0 24px"><img src="${escapar(o.marca.logoUrl)}" alt="${escapar(o.marca.nome)}" height="40" style="height:40px;width:auto;max-width:200px;border:0;display:block"></p>`
    : "";
  const linhas = o.linhas
    .map(
      (l) => `<tr>
        <td style="padding:10px 0;border-bottom:1px solid #e5e7eb;font-size:14px">${escapar(l.rotulo)}${
          l.comparacao ? `<br><span style="font-size:12px;color:${NEUTROS_DE_SAIDA.suave}">${escapar(l.comparacao)}</span>` : ""
        }</td>
        <td style="padding:10px 0 10px 16px;border-bottom:1px solid #e5e7eb;font-size:16px;font-weight:600;text-align:right;white-space:nowrap">${escapar(l.valor)}</td>
      </tr>`,
    )
    .join("");
  const html = `<!doctype html>
<html lang="${o.idioma}">
<body style="margin:0;padding:0;background:${NEUTROS_DE_SAIDA.fundo};font-family:system-ui,-apple-system,Segoe UI,sans-serif;color:${NEUTROS_DE_SAIDA.texto}">
  <div style="max-width:560px;margin:0 auto;padding:32px 24px">
    ${logo}
    <h1 style="font-size:20px;line-height:1.3;margin:0 0 16px;color:${NEUTROS_DE_SAIDA.texto}">${escapar(o.titulo)}</h1>
    <p style="margin:0 0 16px;font-size:15px;line-height:1.5">${escapar(o.introducao)}</p>
    <table role="presentation" style="width:100%;border-collapse:collapse">${linhas}</table>
    <p style="margin:24px 0"><a href="${escapar(o.botao.href)}" style="display:inline-block;padding:12px 24px;background:${o.marca.accent};color:${o.marca.accentFg};border-radius:6px;text-decoration:none;font-weight:600">${escapar(o.botao.rotulo)}</a></p>
    <p style="margin:24px 0 0;font-size:12px;color:${NEUTROS_DE_SAIDA.suave}">${escapar(o.rodape)} — ${escapar(o.marca.nome)}</p>
  </div>
</body>
</html>`;
  const text = [
    o.titulo,
    "",
    o.introducao,
    "",
    ...o.linhas.map((l) => `- ${l.rotulo}: ${l.valor}${l.comparacao ? ` (${l.comparacao})` : ""}`),
    "",
    `${o.botao.rotulo}: ${o.botao.href}`,
    "",
    o.rodape,
  ].join("\n");
  return { subject: `${o.titulo} — ${o.marca.nome}`, html, text };
}
