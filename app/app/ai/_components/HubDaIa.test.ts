import { describe, expect, it } from "vitest";

import type { NavDestination } from "@/lib/navigation/registry";
import { secoesDoHubDaIa } from "./HubDaIa";

const d = (href: string, label = href): NavDestination =>
  ({ href, label, description: "", icon: (() => null) as unknown as NavDestination["icon"] }) as NavDestination;

describe("secoesDoHubDaIa", () => {
  it("segue a ordem e os nomes do protótipo e não perde destino fora do desenho", () => {
    const secoes = secoesDoHubDaIa(
      [
        { section: "Montar o agente", items: [d("/app/ai/credentials"), d("/app/ai/followups"), d("/app/ai/agents")] },
        { section: "Acompanhar o agente", items: [d("/app/ai/cases/avisos", "Aviso no WhatsApp"), d("/app/ai/inbox")] },
      ],
      [{ section: "O histórico que se consulta", items: [d("/app/ai/evolution"), d("/app/audit")] }],
    );
    expect(secoes.map((s) => s.secao)).toEqual(["Montar", "Ensinar", "Acompanhar"]);
    expect(secoes[0]!.cartoes.map((c) => c.nome)).toEqual(["Agentes", "Follow-ups"]);
    expect(secoes[1]!.cartoes.map((c) => c.nome)).toEqual(["Credenciais"]);
    expect(secoes[2]!.cartoes.map((c) => c.nome)).toEqual(["Central de avisos", "Evolução", "Aviso no WhatsApp"]);
  });

  it("sem a Evolução visível na Análise, ela não aparece", () => {
    const secoes = secoesDoHubDaIa([{ section: "Montar o agente", items: [d("/app/ai/agents")] }], []);
    expect(secoes.flatMap((s) => s.cartoes.map((c) => c.href))).toEqual(["/app/ai/agents"]);
  });
});
