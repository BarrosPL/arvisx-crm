import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import { SeletorSegmentado } from "./SeletorSegmentado";

const OPCOES = [
  { valor: "dia", rotulo: "Dia" },
  { valor: "semana", rotulo: "Semana" },
  { valor: "mes", rotulo: "Mês" },
] as const;

describe("<SeletorSegmentado>", () => {
  it("marca a opção atual com aria-pressed e avisa a troca", () => {
    const aoMudar = vi.fn();
    render(<SeletorSegmentado rotulo="Ver por" opcoes={OPCOES} valor="dia" aoMudar={aoMudar} />);
    expect(screen.getByRole("group", { name: "Ver por" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Dia" }).getAttribute("aria-pressed")).toBe("true");
    expect(screen.getByRole("button", { name: "Mês" }).getAttribute("aria-pressed")).toBe("false");
    fireEvent.click(screen.getByRole("button", { name: "Mês" }));
    expect(aoMudar).toHaveBeenCalledWith("mes");
  });

  it("clicar na opção já ativa não dispara", () => {
    const aoMudar = vi.fn();
    render(<SeletorSegmentado rotulo="Ver por" opcoes={OPCOES} valor="dia" aoMudar={aoMudar} />);
    fireEvent.click(screen.getByRole("button", { name: "Dia" }));
    expect(aoMudar).not.toHaveBeenCalled();
  });

  it("alvo de 44px abaixo de 1024px", () => {
    render(<SeletorSegmentado rotulo="Ver por" opcoes={OPCOES} valor="dia" aoMudar={() => {}} />);
    expect(screen.getByRole("button", { name: "Dia" }).className).toContain("min-h-11");
  });
});
