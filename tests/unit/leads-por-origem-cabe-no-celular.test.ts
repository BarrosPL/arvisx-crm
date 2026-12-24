import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

import { LINHA_DO_LEAD_NO_CELULAR } from "@/app/app/analise/leads/linha-no-celular";

// Foto do CI em 390px: as linhas de "Entradas no período" saíam pela direita
// (largura mínima de 640px valendo no celular, nome fora da 1ª linha e o "—"
// da campanha solto). Estas regras garantem que a linha cabe e quebra.
const pagina = readFileSync(join(process.cwd(), "app/app/analise/leads/page.tsx"), "utf8");

describe("Leads por origem no celular", () => {
  it("a largura mínima da tabela e a moldura com rolagem só valem no computador", () => {
    expect(pagina).toContain("lg:min-w-[640px]");
    expect(pagina).not.toMatch(/[\s"`]min-w-\[640px\]/);
    expect(pagina).toContain('"lg:overflow-x-auto lg:rounded-md lg:border lg:border-border"');
  });

  it("o nome ocupa a 1ª linha e o resto quebra sem separador solto", () => {
    expect(LINHA_DO_LEAD_NO_CELULAR).toContain("max-lg:[&_tbody_th]:basis-full");
    expect(LINHA_DO_LEAD_NO_CELULAR).toContain("max-lg:[&_td]:min-w-0");
    expect(LINHA_DO_LEAD_NO_CELULAR).toContain("max-lg:[&_td_p]:inline");
    expect(pagina).toContain("LINHA_DO_LEAD_NO_CELULAR");
  });

  it("a campanha vazia some no celular e o nome é link na cor do protótipo", () => {
    expect(pagina).toContain('!lead.campanha && !lead.anuncio && !lead.conjunto && "max-lg:hidden"');
    expect(pagina).toContain("text-ouro-texto");
  });
});
