import { describe, expect, it, vi } from "vitest";

const caidas = vi.hoisted(() => ({ valor: [] as unknown[] | "erro" }));
vi.mock("@/lib/channels/health", () => ({
  listarConexoesCaidas: async () => {
    if (caidas.valor === "erro") throw new Error("falhou");
    return caidas.valor;
  },
}));

import { descreverImplantacao, lerImplantacao } from "./implantacao";

/** Um cliente de mentira: cada tabela responde com a contagem combinada (ou erro). */
/** O estado do onboarding de quem montou (ou confirmou) o funil. */
const FUNIL_MONTADO = { funil: { pipeline_id: "p1", origem: "vix", etapas: 5 } };

function banco(
  contagens: Record<string, number | "erro">,
  publicados = 0,
  perfil: { modo: string; instalado_em: string | null } | null = null,
  estado: unknown = null,
) {
  return {
    from: (tabela: string) => {
      if (tabela === "organizations") {
        const c: Record<string, unknown> = {};
        c.select = () => c;
        c.eq = () => c;
        c.maybeSingle = async () =>
          estado === "erro" ? { data: null, error: { message: "x" } } : { data: { onboarding_state: estado }, error: null };
        return c;
      }
      if (tabela === "equipe_pronta_perfis") {
        const c: Record<string, unknown> = {};
        c.select = () => c;
        c.eq = () => c;
        c.maybeSingle = async () => ({ data: perfil, error: null });
        return c;
      }
      let soPublicados = false;
      const cadeia: Record<string, unknown> = {};
      const resposta = () => {
        const n = soPublicados ? publicados : contagens[tabela];
        return n === "erro" || n === undefined ? { count: null, error: { message: "x" } } : { count: n, error: null };
      };
      for (const m of ["select", "eq", "is", "in"]) cadeia[m] = () => cadeia;
      cadeia.not = () => {
        soPublicados = true;
        return cadeia;
      };
      cadeia.then = (ok: (v: unknown) => unknown) => Promise.resolve(resposta()).then(ok);
      return cadeia;
    },
  } as never;
}

describe("lerImplantacao", () => {
  it("conta nova: tudo falta, só a pessoa que criou está na equipe", async () => {
    caidas.valor = [];
    const i = await lerImplantacao(
      banco({ channel_sessions: 0, ai_agents: 0, ai_knowledge_sources: 0, contacts: 0, user_organizations: 1, messages: 0, pacote_instalacoes: 0 }, 0, null, {}),
      "org",
    );
    expect(i.passos.every((p) => p.situacao === "pendente")).toBe(true);
    expect(i.completa).toBe(false);
    expect(i.feitos).toBe(0);
  });

  it("canal caído não conta como conectado", async () => {
    caidas.valor = [{}];
    const i = await lerImplantacao(banco({ channel_sessions: 1, ai_agents: 0, ai_knowledge_sources: 0, contacts: 0, user_organizations: 1 }), "org");
    expect(i.passos.find((p) => p.passo === "canal")?.situacao).toBe("pendente");
  });

  it("conta montada: completa", async () => {
    caidas.valor = [];
    const i = await lerImplantacao(
      banco({ channel_sessions: 2, ai_agents: 1, ai_knowledge_sources: 3, contacts: 40, user_organizations: 4, messages: 7 }, 1, null, FUNIL_MONTADO),
      "org",
    );
    expect(i.completa).toBe(true);
    expect(i.feitos).toBe(i.total);
  });

  it("falha ao ler um passo: vira desconhecido, não derruba os outros nem finge que falta, e não declara a implantação terminada", async () => {
    caidas.valor = "erro";
    const i = await lerImplantacao(
      banco({ channel_sessions: 1, ai_agents: "erro", ai_knowledge_sources: 1, contacts: 1, user_organizations: 2, messages: 1 }, 1, null, FUNIL_MONTADO),
      "org",
    );
    const situ = Object.fromEntries(i.passos.map((p) => [p.passo, p.situacao]));
    expect(situ.canal).toBe("desconhecido");
    expect(situ.agente).toBe("desconhecido");
    expect(situ.conhecimento).toBe("feito");
    // Até 25/12/2026 isto era `true` ("nada pendente: só não deu para conferir"), e uma
    // leitura que falhasse encerrava a implantação. Obrigatório não conferido segura.
    expect(i.completa).toBe(false);
  });
});

describe("quem trabalha sozinho", () => {
  it("sem segunda pessoa e sem material, mas com o resto montado: a implantação termina", async () => {
    caidas.valor = [];
    const i = await lerImplantacao(
      banco({ channel_sessions: 1, ai_agents: 4, ai_knowledge_sources: 0, contacts: 12, user_organizations: 1, messages: 3 }, 4, null, FUNIL_MONTADO),
      "org",
    );
    expect(i.passos.find((p) => p.passo === "equipe")?.situacao).toBe("pendente");
    expect(i.completa).toBe(true);
  });
});

describe("descreverImplantacao", () => {
  it("usa o nome que a pessoa lê e nunca nome de tabela ou rota", () => {
    const texto = descreverImplantacao({
      passos: [{ passo: "agente", situacao: "pendente" }, { passo: "canal", situacao: "desconhecido" }],
      completa: false,
      feitos: 0,
      total: 2,
      equipePronta: null,
    });
    expect(texto).toContain("Criar o primeiro agente de IA: FALTA");
    expect(texto).toContain("não consegui conferir");
    expect(texto).not.toMatch(/ai_agents|channel_sessions|\/app\//);
  });
});

describe("contatos e a conta do anel", () => {
  it("WhatsApp conectado e agente publicado, sem nenhum contato ainda: a implantação termina", async () => {
    caidas.valor = [];
    const i = await lerImplantacao(
      banco({ channel_sessions: 1, ai_agents: 1, ai_knowledge_sources: 0, contacts: 0, user_organizations: 1, messages: 1 }, 1, null, FUNIL_MONTADO),
      "org",
    );
    expect(i.passos.find((p) => p.passo === "contatos")?.situacao).toBe("pendente");
    expect(i.completa).toBe(true);
  });

  it("feitos e total contam só os obrigatórios (modelo pronto, agente, funil, canal, publicar, ver atender)", async () => {
    caidas.valor = [];
    const i = await lerImplantacao(
      banco({ channel_sessions: 0, ai_agents: 1, ai_knowledge_sources: 2, contacts: 9, user_organizations: 3, messages: 0 }, 0),
      "org",
    );
    expect(i.total).toBe(6);
    expect(i.feitos).toBe(1);
  });
});

describe("Equipe pronta em ensaio", () => {
  const montada = { channel_sessions: 1, ai_agents: 4, ai_knowledge_sources: 0, contacts: 0, user_organizations: 1, messages: 2 };
  it("agentes publicados, mas a equipe só fala com os telefones de teste: publicar ainda falta", async () => {
    caidas.valor = [];
    const i = await lerImplantacao(banco(montada, 4, { modo: "ensaio", instalado_em: "2026-12-07T10:00:00Z" }), "org");
    expect(i.passos.find((p) => p.passo === "agente_publicado")?.situacao).toBe("pendente");
    expect(i.equipePronta).toBe("ensaio");
    expect(i.completa).toBe(false);
  });

  it("equipe ativada para todos: publicar está feito", async () => {
    caidas.valor = [];
    const i = await lerImplantacao(banco(montada, 4, { modo: "ativo", instalado_em: "2026-12-07T10:00:00Z" }), "org");
    expect(i.passos.find((p) => p.passo === "agente_publicado")?.situacao).toBe("feito");
    expect(i.completa).toBe(true);
  });
});

describe("funil", () => {
  const resto = { channel_sessions: 1, ai_agents: 1, ai_knowledge_sources: 0, contacts: 0, user_organizations: 1, messages: 1 };
  const funilDe = async (estado: unknown, perfil: { modo: string; instalado_em: string | null } | null = null) => {
    caidas.valor = [];
    const i = await lerImplantacao(banco(resto, 1, perfil, estado), "org");
    return { situacao: i.passos.find((p) => p.passo === "funil")?.situacao, completa: i.completa };
  };

  it("o funil semeado em toda empresa nova não conta: sem registro, falta montar", async () => {
    expect(await funilDe({})).toEqual({ situacao: "pendente", completa: false });
    expect(await funilDe(null)).toEqual({ situacao: "pendente", completa: false });
  });

  it("pular não conta como montar", async () => {
    expect(await funilDe({ funil: { skipped: true } })).toEqual({ situacao: "pendente", completa: false });
  });

  it("montado pelo wizard, pelo guia ou pelo Vix: feito", async () => {
    expect((await funilDe({ funil: { pipeline_id: "p1", origem: "pacote", etapas: 6 } })).situacao).toBe("feito");
    expect((await funilDe(FUNIL_MONTADO)).situacao).toBe("feito");
  });

  it("a Equipe pronta instalada já montou o funil dela", async () => {
    expect((await funilDe({}, { modo: "ativo", instalado_em: "2026-12-07T10:00:00Z" })).situacao).toBe("feito");
  });

  it("estado ilegível: desconhecido, e o Vix não afirma nada", async () => {
    expect((await funilDe("erro")).situacao).toBe("desconhecido");
  });
});

describe("ver o agente atender", () => {
  const base = { channel_sessions: 1, ai_agents: 1, ai_knowledge_sources: 0, contacts: 1, user_organizations: 1 };
  it("sem nenhuma resposta da IA enviada: falta, e a implantação não termina", async () => {
    caidas.valor = [];
    const i = await lerImplantacao(banco({ ...base, messages: 0 }, 1, null, FUNIL_MONTADO), "org");
    expect(i.passos.find((p) => p.passo === "primeira_resposta")?.situacao).toBe("pendente");
    expect(i.completa).toBe(false);
  });

  it("uma resposta da IA que saiu para o cliente: feito, e a implantação termina", async () => {
    caidas.valor = [];
    const i = await lerImplantacao(banco({ ...base, messages: 1 }, 1, null, FUNIL_MONTADO), "org");
    expect(i.passos.find((p) => p.passo === "primeira_resposta")?.situacao).toBe("feito");
    expect(i.completa).toBe(true);
  });
});

describe("o passo do modelo pronto", () => {
  const vazio = { channel_sessions: 0, ai_agents: 0, ai_knowledge_sources: 0, contacts: 0, user_organizations: 1, messages: 0 };

  it("vem primeiro e fica feito com um modelo instalado", async () => {
    caidas.valor = [];
    const i = await lerImplantacao(banco({ ...vazio, pacote_instalacoes: 1 }, 0, null, {}), "org");
    expect(i.passos[0]).toEqual({ passo: "pacote", situacao: "feito" });
    expect(i.passos.find((p) => p.passo === "agente")?.situacao).toBe("pendente");
  });

  it("falta enquanto não há modelo nem agente e funil montados por outro caminho", async () => {
    caidas.valor = [];
    const semModelo = await lerImplantacao(banco({ ...vazio, pacote_instalacoes: 0 }, 0, null, {}), "org");
    expect(semModelo.passos[0]).toEqual({ passo: "pacote", situacao: "pendente" });
    const peloOutroCaminho = await lerImplantacao(banco({ ...vazio, ai_agents: 1, pacote_instalacoes: 0 }, 0, null, FUNIL_MONTADO), "org");
    expect(peloOutroCaminho.passos[0]).toEqual({ passo: "pacote", situacao: "feito" });
  });
});
