/**
 * "PROPOSTAS" É SÓ O ORÇAMENTO.
 *
 * Uma cliente perguntou "eu cadastro e depois gero? como fica a proposta
 * unificada?" depois de passar por telas diferentes com o mesmo nome: as
 * propostas comerciais do CRM, a lista de próximos passos sugeridos pela IA
 * (`/app/ai/proposals`) e as melhorias que o agente sugere para si mesmo. O
 * nome "Propostas" fica com o orçamento (CRM e a configuração dele); as telas
 * de IA ganharam nomes que dizem o que fazem. A rota não mudou.
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";

import { describe, expect, it } from "vitest";

import { NAV_CATALOG } from "@/lib/navigation/catalogo";

describe("o nome Propostas não colide com as telas de IA", () => {
  it("a tela /app/ai/proposals se chama Sugestões da IA e descreve próximos passos", () => {
    const tela = NAV_CATALOG.find((d) => d.href === "/app/ai/proposals");
    expect(tela?.label).toBe("Sugestões da IA");
    expect(tela?.description).toMatch(/próximos passos/i);
  });

  it("no menu, Propostas só nomeia o orçamento e a configuração dele", () => {
    const comNome = NAV_CATALOG.filter((d) => d.label === "Propostas").map((d) => d.href).sort();
    expect(comNome).toEqual(["/app/proposals", "/app/settings/tenant/proposals"]);
  });

  it("a aba do agente se chama Propostas (protótipo aprovado) e a seção dentro dela, Melhorias sugeridas", () => {
    // Rodada de fidelidade (21/12/2026): o dono mandou a tela igual ao protótipo
    // `#/agentes/<id>`, que chama a aba de "Propostas". O menu continua sem colisão
    // (o teste acima), e o conteúdo da aba segue nomeado "Melhorias sugeridas".
    const abas = readFileSync(join(process.cwd(), "app/app/ai/agents/[id]/_components/AgentTabs.tsx"), "utf8");
    expect(abas).toContain('<TabsTrigger value="propostas">{t("Propostas")}</TabsTrigger>');
    expect(abas).toContain('aria-label={t("Melhorias sugeridas")}');
  });
});
