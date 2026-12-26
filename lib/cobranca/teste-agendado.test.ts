import { describe, expect, it } from "vitest";

import { decidirDatasDoTeste, iniciarTestesAgendados, validarNovoFimDoTeste } from "./teste-agendado";
import { decidirRegua, type AssinaturaNaRegua } from "./regua";

const DIA = 86_400_000;
const agora = new Date("2027-01-10T12:00:00Z");
const d = (dias: number) => new Date(agora.getTime() + dias * DIA);

describe("decidirDatasDoTeste", () => {
  it("início futuro sem fim: fim = início + dias do plano, agendado", () => {
    const r = decidirDatasDoTeste({ agora, inicio: d(5), fim: null, diasDoPlano: 7 });
    expect(r).toEqual({ ok: true, inicio: d(5), fim: d(12), comecaJa: false });
  });
  it("início de hoje (antes de agora): começa já e conta os dias a partir de agora", () => {
    const r = decidirDatasDoTeste({ agora, inicio: new Date("2027-01-10T00:00:00Z"), fim: null, diasDoPlano: 7 });
    expect(r).toEqual({ ok: true, inicio: agora, fim: d(7), comecaJa: true });
  });
  it("recusas: passado, longe demais, fim antes do início, mais de 90 dias, plano sem dias e sem fim", () => {
    expect(decidirDatasDoTeste({ agora, inicio: d(-2), fim: null, diasDoPlano: 7 }).ok).toBe(false);
    expect(decidirDatasDoTeste({ agora, inicio: d(181), fim: null, diasDoPlano: 7 }).ok).toBe(false);
    expect(decidirDatasDoTeste({ agora, inicio: d(5), fim: d(5), diasDoPlano: 7 }).ok).toBe(false);
    expect(decidirDatasDoTeste({ agora, inicio: d(5), fim: d(96), diasDoPlano: 7 }).ok).toBe(false);
    expect(decidirDatasDoTeste({ agora, inicio: d(5), fim: null, diasDoPlano: 0 }).ok).toBe(false);
  });
});

describe("validarNovoFimDoTeste", () => {
  it("futuro e até 90 dias do início", () => {
    expect(validarNovoFimDoTeste({ agora, inicioDoTeste: d(-3), fim: d(10) }).ok).toBe(true);
    expect(validarNovoFimDoTeste({ agora, inicioDoTeste: d(-3), fim: d(-1) }).ok).toBe(false);
    expect(validarNovoFimDoTeste({ agora, inicioDoTeste: d(-3), fim: d(88) }).ok).toBe(false);
  });
});

describe("a régua respeita o fim escolhido", () => {
  const base: AssinaturaNaRegua = {
    estado: "trial", temProvedor: false, cancelaNoFim: false, assinaturasVivas: 0, trialAte: d(20), vencidaDesde: null,
    proximoVencimento: null, prazoExtraAte: null, ultimoAviso: null, ultimoAvisoEm: null, relidaEm: null,
    entradaPendente: false, periodoPagoDesde: null,
  };
  const org = { status: "active", suspendedKind: null };
  it("fim estendido para daqui a 20 dias: nada a fazer hoje", () => {
    expect(decidirRegua(base, org, agora, 5).acao).toEqual({ tipo: "nada" });
  });
  it("aviso zerado pela mudança de fim: avisa de novo 3 dias antes do NOVO fim", () => {
    const r = decidirRegua({ ...base, trialAte: d(2) }, org, agora, 5);
    expect(r.acao).toMatchObject({ tipo: "avisar", aviso: "trial_acabando", data: d(2) });
  });
});

describe("iniciarTestesAgendados", () => {
  it("devolve os desfechos da função e nunca lança", async () => {
    const linhas = [{ organization_id: "o", plano_id: "p", trial_ate: "x", desfecho: "iniciado" }];
    const ok = { rpc: async () => ({ data: linhas, error: null }) };
    expect(await iniciarTestesAgendados(ok as never, agora)).toEqual(linhas);
    const erro = { rpc: async () => ({ data: null, error: { code: "42883", message: "x" } }) };
    expect(await iniciarTestesAgendados(erro as never, agora)).toEqual([]);
    const lanca = { rpc: async () => { throw new Error("rede"); } };
    expect(await iniciarTestesAgendados(lanca as never, agora)).toEqual([]);
  });
});
