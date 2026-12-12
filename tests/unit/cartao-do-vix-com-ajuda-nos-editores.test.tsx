/**
 * Configurações › Empresa: UM cartão de assistente, o do Vix (decisão do Lucas, 12/12/2026).
 *
 * A 1.145 do Deskcomm trouxe o cartão "Usar o assistente do CRM nesta empresa" (a IA nos editores
 * de follow-up e automação, capacidade `assistente_do_crm` do módulo `studio`). No ArvisX ele sai
 * da tela e vira uma chave a mais no cartão do Vix: "Ajudar nos editores de follow-up e automação".
 * A rota e a regra do Deskcomm seguem as mesmas.
 *
 * O que se prova:
 *   1. sem o `studio` instalado (sem `editores`), a chave não aparece;
 *   2. com ele, a chave mostra o estado gravado e grava pela MESMA rota do cartão do Deskcomm;
 *   3. a página não monta mais o cartão do Deskcomm.
 */
import { readFileSync } from "node:fs";
import path from "node:path";

import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

const api = vi.hoisted(() => ({ patch: vi.fn() }));
vi.mock("@/lib/api/client", () => ({ apiClient: { patch: api.patch } }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: vi.fn() }) }));
vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }));
vi.mock("@/components/feedback/ApiErrorToast", () => ({ showApiError: vi.fn() }));

import { AssistenteDaEmpresa } from "@/app/app/settings/tenant/_assistente-vix";

const ORG = "a1770000-0000-4000-8000-000000000001";

afterEach(() => {
  cleanup();
  api.patch.mockReset();
});

describe("cartão do Vix em Configurações › Empresa", () => {
  it("sem o módulo studio, a chave dos editores não aparece", () => {
    render(<AssistenteDaEmpresa ligadoNaEmpresa temDireito />);
    expect(screen.getByRole("heading", { name: "Vix" })).toBeTruthy();
    expect(screen.queryByTestId("assistente-editores")).toBeNull();
  });

  it("com o studio, a chave mostra o estado e grava pela rota do assistente do CRM", async () => {
    api.patch.mockResolvedValue({ data: { enabled: true } });
    render(<AssistenteDaEmpresa ligadoNaEmpresa temDireito editores={{ habilitado: false, organizacao: ORG }} />);
    const chave = screen.getByRole("switch", { name: "Ajudar nos editores de follow-up e automação" });
    expect(chave.getAttribute("aria-checked")).toBe("false");

    fireEvent.click(chave);

    await waitFor(() => expect(chave.getAttribute("aria-checked")).toBe("true"));
    expect(api.patch).toHaveBeenCalledWith("/api/v1/settings/assistente-do-crm", {
      enabled: true,
      organizacao_da_aba: ORG,
    });
  });

  it("a página monta só o cartão do Vix (o do Deskcomm sai da tela, o código fica)", () => {
    const pagina = readFileSync(path.join(process.cwd(), "app/app/settings/tenant/page.tsx"), "utf8");
    expect(pagina).not.toMatch(/<AssistenteDaEmpresaForm\b/);
    expect(pagina).toMatch(/<AssistenteDaEmpresa\b[\s\S]*?editores=/);
  });
});
