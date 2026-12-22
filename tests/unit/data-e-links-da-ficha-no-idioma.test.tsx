/**
 * A FICHA ESCREVE A DATA NO IDIOMA DA ORGANIZAÇÃO E O LINK POR EXTENSO
 * (fidelidade, 22/12/2026).
 *
 * - O `<input type="date">` seguia o idioma do NAVEGADOR (`01/20/2027` numa
 *   organização em português). `CampoDeDataNoIdioma` escreve e lê pela etiqueta
 *   do idioma de quem lê, e grava o mesmo `AAAA-MM-DD`.
 * - A Visão geral escreve o endereço do link, como o protótipo; o card do funil
 *   continua com as siglas (`porExtenso` ausente).
 */
import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import { CampoDeDataNoIdioma } from "@/components/contacts/CampoDeDataNoIdioma";
import { ListaDeLinks } from "@/components/contacts/ListaDeLinks";
import { lerDiaMesAno, ordemDoDiaMesAno } from "@/lib/i18n/datas";

const idioma = vi.hoisted(() => ({ tag: "pt-BR" }));
vi.mock("@/hooks/i18n/useT", () => ({ useT: () => (s: string) => s }));
vi.mock("@/hooks/i18n/useLocaleDeData", () => ({ useTagDeIdioma: () => idioma.tag }));

describe("lerDiaMesAno", () => {
  it("português e espanhol: dia/mês/ano", () => {
    expect(ordemDoDiaMesAno("pt-BR")).toEqual(["day", "month", "year"]);
    expect(lerDiaMesAno("20/01/2027", "pt-BR")).toBe("2027-01-20");
    expect(lerDiaMesAno("5/3/2027", "es")).toBe("2027-03-05");
  });

  it("inglês: mês/dia/ano", () => {
    expect(lerDiaMesAno("01/20/2027", "en-US")).toBe("2027-01-20");
  });

  it("data impossível, ano curto ou texto incompleto: null", () => {
    expect(lerDiaMesAno("31/02/2027", "pt-BR")).toBeNull();
    expect(lerDiaMesAno("20/01/27", "pt-BR")).toBeNull();
    expect(lerDiaMesAno("20/01", "pt-BR")).toBeNull();
    expect(lerDiaMesAno("", "pt-BR")).toBeNull();
  });
});

describe("CampoDeDataNoIdioma", () => {
  it("mostra dd/mm/aaaa em português, qualquer que seja o navegador", () => {
    idioma.tag = "pt-BR";
    render(<CampoDeDataNoIdioma id="d" valor="2027-01-20" aoMudar={() => {}} />);
    expect((screen.getByRole("textbox") as HTMLInputElement).value).toBe("20/01/2027");
  });

  it("digitar e sair do campo grava AAAA-MM-DD; texto inválido avisa e não grava", () => {
    idioma.tag = "pt-BR";
    const aoMudar = vi.fn();
    render(<CampoDeDataNoIdioma id="d" valor="" aoMudar={aoMudar} />);
    const campo = screen.getByRole("textbox");
    fireEvent.change(campo, { target: { value: "05/03/2027" } });
    fireEvent.blur(campo);
    expect(aoMudar).toHaveBeenCalledWith("2027-03-05");

    aoMudar.mockClear();
    fireEvent.change(campo, { target: { value: "32/13/2027" } });
    fireEvent.blur(campo);
    expect(aoMudar).not.toHaveBeenCalled();
    expect(screen.getByRole("alert")).toHaveTextContent("Data inválida.");
  });

  it("apagar o texto apaga a data", () => {
    const aoMudar = vi.fn();
    render(<CampoDeDataNoIdioma id="d" valor="2027-01-20" aoMudar={aoMudar} />);
    const campo = screen.getByRole("textbox");
    fireEvent.change(campo, { target: { value: "" } });
    fireEvent.blur(campo);
    expect(aoMudar).toHaveBeenCalledWith("");
  });
});

describe("ListaDeLinks", () => {
  const LINKS = [{ tipo: "instagram", href: "https://www.instagram.com/mari.alb/" }];

  it("porExtenso: escreve o endereço, e o nome acessível continua o do tipo", () => {
    render(<ListaDeLinks links={LINKS} porExtenso />);
    const link = screen.getByRole("link", { name: "Abrir Instagram" });
    expect(link).toHaveTextContent("instagram.com/mari.alb");
    expect(link).toHaveAttribute("href", LINKS[0]!.href);
  });

  it("sem a prop: a sigla de sempre (card do funil, Diagnóstico)", () => {
    render(<ListaDeLinks links={LINKS} />);
    expect(screen.getByRole("link", { name: "Abrir Instagram" })).toHaveTextContent("IG");
  });
});
