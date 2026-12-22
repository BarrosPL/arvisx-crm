/**
 * O interruptor "Sem interesse em ofertas" da inbox é um `Switch` dentro de um
 * `AlertDialogTrigger asChild`. O gatilho troca o `data-state` do botão para
 * "closed", e as cores que liam `data-[state=unchecked]` sumiam: trilho sem
 * borda nem fundo, bolinha branca invisível no painel (run 51060845086).
 * As cores leem `aria-checked`, que é só do Switch.
 */
import { afterEach, describe, expect, it } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";

import { AlertDialog, AlertDialogTrigger } from "@/components/ui/alert-dialog";
import { Switch } from "@/components/ui/switch";

afterEach(cleanup);

describe("Switch dentro de um gatilho Radix", () => {
  it("o estado que pinta o trilho sobrevive ao asChild do gatilho", () => {
    render(
      <AlertDialog>
        <AlertDialogTrigger asChild>
          <Switch checked={false} aria-label="Sem interesse em ofertas" />
        </AlertDialogTrigger>
      </AlertDialog>,
    );
    const trilho = screen.getByRole("switch", { name: "Sem interesse em ofertas" });
    // O gatilho de fato sobrescreve o data-state: é por isso que ele não serve.
    expect(trilho.getAttribute("data-state")).toBe("closed");
    expect(trilho.getAttribute("aria-checked")).toBe("false");
    const classes = trilho.className.split(/\s+/);
    // Desligado é a base: borda de controle (3:1) e o fundo do trilho, sem variante.
    expect(classes).toContain("border-border-control");
    expect(classes).toContain("bg-surface-3");
    expect(classes).toContain("aria-checked:bg-success");
    expect(classes.some((c) => c.includes("data-[state="))).toBe(false);
  });
});
