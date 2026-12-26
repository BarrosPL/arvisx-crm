import { describe, expect, it } from "vitest";

import { buildEmailDoRelatorioMensal } from "@/lib/email/templates/relatorio-mensal";

import { configuracaoDoRelatorioMensalSchema } from "./configuracao";
import { janelaDoMes, mesAnterior, mesParaGerar, primeiroDiaUtil, ultimoDiaDoMes, ultimoMesFechado } from "./periodo";
import { formatarDuracao, linhasDoRelatorio, resumoParaWhatsApp } from "./texto";
import { lerRelatorioDoMes, numerosDe, type NumerosDoMes, type RelatorioDoMes } from "./tipos";

const t = (s: string) => s;
const FUSO = "America/Sao_Paulo";

describe("calendário do relatório mensal", () => {
  it("mês anterior e último dia", () => {
    expect(mesAnterior("2027-01")).toBe("2026-12");
    expect(mesAnterior("2026-12")).toBe("2026-11");
    expect(ultimoDiaDoMes("2027-02")).toBe("2027-02-28");
    expect(ultimoDiaDoMes("2028-02")).toBe("2028-02-29");
  });

  it("1º dia útil pula fim de semana e feriado nacional (1º de janeiro)", () => {
    expect(primeiroDiaUtil("2027-01")).toBe("2027-01-04"); // 1/1 sexta é feriado; 2 e 3 fim de semana
    expect(primeiroDiaUtil("2026-12")).toBe("2026-12-01");
    expect(primeiroDiaUtil("2027-05")).toBe("2027-05-03"); // 1/5 sábado
  });

  it("a janela do mês é a do fuso da organização, semiaberta", () => {
    const j = janelaDoMes("2026-12", FUSO);
    expect(j.from).toBe("2026-12-01T03:00:00.000Z");
    expect(j.to).toBe("2027-01-01T03:00:00.000Z");
  });

  it("⭐ gera no 1º dia útil a partir das 8h locais, uma vez; atrasado ainda sai no mesmo mês", () => {
    const nada = () => false;
    // 04/01/2027 07:30 em São Paulo (10:30Z): ainda não
    expect(mesParaGerar({ agora: new Date("2027-01-04T10:30:00Z"), fuso: FUSO, existe: nada })).toBeNull();
    // 08:05 local: gera dezembro
    expect(mesParaGerar({ agora: new Date("2027-01-04T11:05:00Z"), fuso: FUSO, existe: nada })).toBe("2026-12");
    // já existe: nada
    expect(mesParaGerar({ agora: new Date("2027-01-04T11:05:00Z"), fuso: FUSO, existe: (m) => m === "2026-12" })).toBeNull();
    // instalação parada no dia 4: sai no dia 12
    expect(mesParaGerar({ agora: new Date("2027-01-12T03:30:00Z"), fuso: FUSO, existe: nada })).toBe("2026-12");
    // antes do 1º dia útil (sábado 02/01): nada
    expect(mesParaGerar({ agora: new Date("2027-01-02T15:00:00Z"), fuso: FUSO, existe: nada })).toBeNull();
    expect(ultimoMesFechado(new Date("2027-01-02T15:00:00Z"), FUSO)).toBe("2026-12");
  });
});

const vazio: NumerosDoMes = numerosDe({});
const rel = (atual: Partial<NumerosDoMes>, anterior: Partial<NumerosDoMes> = {}): RelatorioDoMes => ({
  versao: 1,
  mes: "2026-12",
  fuso: FUSO,
  moeda: "BRL",
  atual: { ...vazio, ...atual },
  anterior: { ...vazio, ...anterior },
});

describe("o texto em linguagem de resultado", () => {
  it("⭐ sem dado é 'sem dado', nunca zero; sem horário da equipe diz como resolver", () => {
    const linhas = linhasDoRelatorio(rel({}), "pt-BR", t);
    expect(linhas.every((l) => l.valor.startsWith("sem dado"))).toBe(true);
    expect(linhas.find((l) => l.chave === "conversas_da_ia_fora_do_horario")?.valor).toBe("sem dado (defina o horário da equipe)");
    expect(linhas.every((l) => l.comparacao === null)).toBe(true);
  });

  it("compara com o mês anterior; no tempo de resposta, menor é melhor", () => {
    const linhas = linhasDoRelatorio(
      rel(
        { contatos_atendidos_pela_ia: 150, primeira_resposta_mediana_segundos: 30, vendido_centavos: 123456 },
        { contatos_atendidos_pela_ia: 100, primeira_resposta_mediana_segundos: 60 },
      ),
      "pt-BR",
      t,
    );
    const de = (c: keyof NumerosDoMes) => linhas.find((l) => l.chave === c)!;
    expect(de("contatos_atendidos_pela_ia")).toMatchObject({ valor: "150", comparacao: "50% a mais que no mês anterior ▲" });
    expect(de("primeira_resposta_mediana_segundos")).toMatchObject({ valor: "30 s", comparacao: "50% a menos que no mês anterior ▲" });
    expect(de("vendido_centavos").valor).toMatch(/R\$\s?1\.234,56/);
  });

  it("duração legível", () => {
    expect(formatarDuracao(45, t)).toBe("{n} s".replace("{n}", "45"));
    expect(formatarDuracao(300, t)).toBe("5 min");
    expect(formatarDuracao(3900, t)).toBe("1 h 5 min");
    expect(formatarDuracao(null, t)).toBe("sem dado");
  });

  it("resumo do WhatsApp curto, com o link do relatório", () => {
    const r = resumoParaWhatsApp(rel({ contatos_atendidos_pela_ia: 10, agendamentos: 3, vendas: 2 }), "pt-BR", t, "https://crm/app/relatorio-mensal/2026-12");
    expect(r.split("\n").length).toBeLessThanOrEqual(8);
    expect(r).toContain("Contatos atendidos pela IA: 10");
    expect(r).toContain("https://crm/app/relatorio-mensal/2026-12");
  });

  it("o e-mail escapa o texto e leva as linhas", () => {
    const marca = { nome: "Marca <x>", logoUrl: null, accent: "#000000", accentFg: "#ffffff" } as never;
    const e = buildEmailDoRelatorioMensal({
      titulo: "Resultados",
      introducao: "intro",
      linhas: linhasDoRelatorio(rel({ agendamentos: 4 }), "pt-BR", t),
      marca,
      botao: { rotulo: "Abrir", href: "https://crm/x" },
      rodape: "rodapé",
      idioma: "pt-BR",
    });
    expect(e.subject).toBe("Resultados — Marca <x>");
    expect(e.html).toContain("Marca &lt;x&gt;");
    expect(e.text).toContain("Agendamentos criados: 4");
  });
});

describe("conteúdo salvo e configuração", () => {
  it("lê o jsonb salvo e normaliza número não finito para sem dado", () => {
    const lido = lerRelatorioDoMes({ mes: "2026-12", moeda: "BRL", atual: { vendas: "3", agendamentos: "x" }, anterior: null });
    expect(lido?.atual.vendas).toBe(3);
    expect(lido?.atual.agendamentos).toBeNull();
    expect(lerRelatorioDoMes(null)).toBeNull();
  });

  it("Zod: e-mails válidos, no máximo 10, campos extras recusados", () => {
    expect(configuracaoDoRelatorioMensalSchema.safeParse({ ligado: true, emails_extras: ["A@B.com "], whatsapp_ligado: false }).data?.emails_extras).toEqual(["a@b.com"]);
    expect(configuracaoDoRelatorioMensalSchema.safeParse({ ligado: true, emails_extras: ["nao-e-email"], whatsapp_ligado: false }).success).toBe(false);
    expect(configuracaoDoRelatorioMensalSchema.safeParse({ ligado: true, emails_extras: Array.from({ length: 11 }, (_, i) => `a${i}@b.com`), whatsapp_ligado: false }).success).toBe(false);
    expect(configuracaoDoRelatorioMensalSchema.safeParse({ ligado: true, emails_extras: [], whatsapp_ligado: false, organization_id: "x" }).success).toBe(false);
  });
});
