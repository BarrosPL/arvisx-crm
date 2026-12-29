// app/app/settings/tenant/proposals/_client.test.tsx
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { ProposalsSettingsClient } from "./_client";

const get = vi.hoisted(() => vi.fn());
const patch = vi.hoisted(() => vi.fn());
vi.mock("@/lib/api/client", () => ({ apiClient: { get, patch } }));
vi.mock("@/hooks/i18n/useT", () => ({ useT: () => (chave: string) => chave }));
vi.mock("@/hooks/auth/AuthProvider", () => ({ useAuth: () => ({ activeOrg: { role: "admin" } }) }));
vi.mock("@/components/feedback/ApiErrorToast", () => ({ showApiError: vi.fn() }));
vi.mock("@/components/area/ConfigurarDaArea", () => ({ CONFIGURAR_PROPOSTAS: [] }));
vi.mock("@/components/shell/CabecalhoDeConfigurar", () => ({ CabecalhoDeConfigurar: () => null }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: vi.fn(), push: vi.fn() }) }));
const toastSuccess = vi.hoisted(() => vi.fn());
vi.mock("sonner", () => ({ toast: { success: toastSuccess, error: vi.fn() } }));

// O Radix Switch exige polyfills que o jsdom não tem.
window.HTMLElement.prototype.scrollIntoView = vi.fn();
window.HTMLElement.prototype.hasPointerCapture = vi.fn(() => false);
window.HTMLElement.prototype.setPointerCapture = vi.fn();
window.HTMLElement.prototype.releasePointerCapture = vi.fn();
globalThis.ResizeObserver = class {
  observe() {}
  unobserve() {}
  disconnect() {}
};

function config(enabled: boolean) {
  return { data: { enabled, default_valid_days: 30, default_conditions: null, avisar_no_whatsapp: true } };
}

describe("ProposalsSettingsClient", () => {
  beforeEach(() => {
    get.mockReset();
    patch.mockReset();
    toastSuccess.mockReset();
  });

  it("offers a retry instead of an editable form when the settings request fails", async () => {
    get.mockRejectedValueOnce(new Error("timeout")).mockResolvedValueOnce(config(true));
    render(<ProposalsSettingsClient />);
    const retry = await screen.findByRole("button", { name: "Tentar novamente" });
    expect(screen.queryByText("Salvar")).toBeNull();
    fireEvent.click(retry);
    expect(await screen.findByRole("spinbutton")).toHaveValue(30);
    expect(screen.getByRole("link", { name: "Modelos de proposta" })).toBeInTheDocument();
    expect(patch).not.toHaveBeenCalled();
  });

  it("mostra o link Modelos de proposta quando as propostas estão ligadas", async () => {
    get.mockResolvedValue(config(true));
    render(<ProposalsSettingsClient />);
    await waitFor(() => expect(screen.getByRole("link", { name: "Modelos de proposta" })).toBeInTheDocument());
  });

  it("esconde o link Modelos de proposta enquanto as propostas estão desligadas (empresa não habilitou)", async () => {
    get.mockResolvedValue(config(false));
    render(<ProposalsSettingsClient />);
    // A tela carrega a config e renderiza o estado salvo.
    await waitFor(() => expect(screen.getByText("Salvar alterações")).toBeInTheDocument());
    // O link só aparece com o valor SALVO como verdadeiro — com a empresa
    // desligada, ele não existe, porque levaria a uma tela que trava (issue #1889).
    expect(screen.queryByRole("link", { name: "Modelos de proposta" })).toBeNull();
    // Virar o switch SEM salvar não libera o link: o estado salvo é que manda.
    fireEvent.click(await screen.findAllByRole("switch").then((s) => s[0]!));
    await waitFor(() => expect(screen.queryByRole("link", { name: "Modelos de proposta" })).toBeNull());
    // Salvar, sim: a partir daí o valor é o salvo e o link aparece.
    fireEvent.click(screen.getByRole("button", { name: "Salvar alterações" }));
    await waitFor(() => expect(screen.getByRole("link", { name: "Modelos de proposta" })).toBeInTheDocument());
  });

  it("ligar o switch e salvar mantém o comportamento de salvar no estado atual", async () => {
    get.mockResolvedValue(config(false));
    patch.mockResolvedValue({ data: {} });
    render(<ProposalsSettingsClient />);
    const switchs = await screen.findAllByRole("switch");
    fireEvent.click(switchs[0]!);
    fireEvent.click(screen.getByRole("button", { name: "Salvar alterações" }));
    await waitFor(() =>
      expect(patch).toHaveBeenCalledWith(
        "/api/v1/settings/proposals",
        expect.objectContaining({ enabled: true }),
      ),
    );
  });

  it("salvar confirma com um aviso na tela", async () => {
    get.mockResolvedValue(config(true));
    patch.mockResolvedValue({ data: {} });
    render(<ProposalsSettingsClient />);
    fireEvent.click(await screen.findByRole("button", { name: "Salvar alterações" }));
    await waitFor(() => expect(toastSuccess).toHaveBeenCalledWith("Configurações de propostas salvas."));
  });

  it("salvar que falha não confirma", async () => {
    get.mockResolvedValue(config(true));
    patch.mockRejectedValue(new Error("recusado"));
    render(<ProposalsSettingsClient />);
    fireEvent.click(await screen.findByRole("button", { name: "Salvar alterações" }));
    await waitFor(() => expect(patch).toHaveBeenCalled());
    expect(toastSuccess).not.toHaveBeenCalled();
  });

  it("os campos de padrão dizem a quem valem", async () => {
    get.mockResolvedValue(config(true));
    render(<ProposalsSettingsClient />);
    expect(await screen.findByLabelText("Validade padrão (dias)")).toHaveAccessibleDescription(
      "Vale para toda proposta nova, feita pela equipe ou pela IA. Dá para mudar a data em cada proposta.",
    );
    expect(screen.getByLabelText("Condições padrão")).toHaveAccessibleDescription(
      "Entra em toda proposta nova em que o campo de condições ficar em branco.",
    );
  });
});
