import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { BarraDeMeta, fracaoDaMeta } from "./BarraDeMeta";

describe("fracaoDaMeta", () => {
  it("calcula e deixa passar de 1", () => {
    expect(fracaoDaMeta(43200, 60000)).toBeCloseTo(0.72);
    expect(fracaoDaMeta(21, 20)).toBeCloseTo(1.05);
  });
  it("meta 0 ou ausente é null", () => {
    expect(fracaoDaMeta(10, 0)).toBeNull();
    expect(fracaoDaMeta(10, null)).toBeNull();
  });
});

describe("<BarraDeMeta>", () => {
  it("mostra o % e limita o trilho a 100", () => {
    render(<BarraDeMeta testId="m" nome="Rita" atual={21} meta={20} direita="Meta atingida." />);
    const m = screen.getByTestId("m");
    expect(m.querySelector("[data-percentual]")?.textContent).toBe("105%");
    expect(screen.getByRole("progressbar").getAttribute("aria-valuenow")).toBe("100");
    expect(m.hasAttribute("data-meta-atingida")).toBe(true);
  });

  it("sem meta mostra o traço", () => {
    render(
      <BarraDeMeta testId="m" nome="Empresa" atual={5} meta={0} sufixoDoPercentual="da meta" />,
    );
    expect(screen.getByTestId("m").querySelector("[data-percentual]")?.textContent).toBe("—");
  });
});
