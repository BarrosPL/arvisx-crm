import { describe, expect, it } from "vitest";

import { PACOTE_IMIGRACAO } from "../ramos/imigracao";
import { comAjustes } from "./ajustes";
import { hashDe, itensDoPacote } from "./itens";

const taxas = PACOTE_IMIGRACAO.respostasRapidas.find((r) => r.chave === "taxas")!;

describe("ajustar antes de instalar", () => {
  it("sem ajuste, o modelo volta igual e nada é marcado como da empresa", () => {
    const r = comAjustes(PACOTE_IMIGRACAO, {});
    expect(r.pacote).toBe(PACOTE_IMIGRACAO);
    expect(r.hashDoModelo.size).toBe(0);
  });

  it("troca atalho e texto só da resposta ajustada e guarda o hash do que o modelo traria", () => {
    const r = comAjustes(PACOTE_IMIGRACAO, { "respostas:taxas": { atalho: "/valores", texto: "Texto da empresa" } });
    const nova = r.pacote.respostasRapidas.find((x) => x.chave === "taxas")!;
    expect(nova).toMatchObject({ atalho: "/valores", texto: "Texto da empresa" });
    const outras = r.pacote.respostasRapidas.filter((x) => x.chave !== "taxas");
    expect(outras).toEqual(PACOTE_IMIGRACAO.respostasRapidas.filter((x) => x.chave !== "taxas"));
    const original = itensDoPacote(PACOTE_IMIGRACAO).find((i) => i.peca === "respostas" && i.chave === "taxas")!;
    expect(r.hashDoModelo.get("respostas:taxas")).toBe(hashDe(original.conteudo));
    expect(original.conteudo).toEqual({ shortcut: taxas.atalho, body: taxas.texto });
  });

  it("ajuste igual ao modelo não conta como edição; chave que o modelo não tem é ignorada", () => {
    const r = comAjustes(PACOTE_IMIGRACAO, {
      "respostas:taxas": { atalho: taxas.atalho, texto: taxas.texto },
      "respostas:nao-existe": { atalho: "/x", texto: "y" },
    });
    expect(r.hashDoModelo.size).toBe(0);
    expect(r.pacote.respostasRapidas).toEqual(PACOTE_IMIGRACAO.respostasRapidas);
  });
});
