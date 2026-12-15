/**
 * Por qual número sai a resposta numa conversa de número EXCLUÍDO.
 *
 * O caso que originou isto: o histórico de um CRM antigo importado para uma
 * sessão arquivada, sem telefone; a equipe abria a conversa antiga, respondia,
 * e a mensagem falhava com `channel_archived`. A regra é medida em degraus
 * (ver o cabeçalho do módulo) e o leitor com um banco falso que aplica os
 * filtros — o que se prova é que nenhum número excluído é oferecido e que
 * cada configuração existente decide o que lhe cabe.
 */
import { describe, expect, it } from "vitest";

import {
  conversaEmNumeroExcluido,
  decidirNumeroDeEnvio,
  numeroDaConversaExcluida,
  trocaPelaDeNumeroVivo,
} from "./conversa-de-numero-excluido";
import { numeroDaConversaForaDaLista } from "@/lib/inbox/outros-numeros";

const VENDAS = "funil-vendas";
const SERVICO = "funil-servico";
const OUTRO_SERVICO = "funil-outro-servico";

const comercial = { id: "num-comercial", entry_pipeline_id: VENDAS };
const operacional = { id: "num-operacional", entry_pipeline_id: null };

describe("decidirNumeroDeEnvio — a regra em degraus", () => {
  it("negócio no funil de vendas vai pelo número cujo funil de entrada é o de vendas", () => {
    expect(
      decidirNumeroDeEnvio({
        elegiveis: [comercial, operacional],
        funilDoNegocio: VENDAS,
        numerosDoDono: [],
        numerosDasConversas: [operacional.id],
      }),
    ).toEqual({ tipo: "numero", canalId: comercial.id, regra: "funil_do_negocio" });
  });

  it("negócio num funil de serviço não vai pelo número dedicado a outro funil", () => {
    // Nenhum número tem o funil de serviço como entrada: o de vendas sai da
    // lista, mesmo sendo o da conversa mais recente do contato.
    expect(
      decidirNumeroDeEnvio({
        elegiveis: [comercial, operacional],
        funilDoNegocio: OUTRO_SERVICO,
        numerosDoDono: [],
        numerosDasConversas: [comercial.id],
      }),
    ).toEqual({ tipo: "numero", canalId: operacional.id, regra: "funil_do_negocio" });
  });

  it("o dono do negócio decide quando o funil não decide", () => {
    const a = { id: "a", entry_pipeline_id: null };
    const b = { id: "b", entry_pipeline_id: null };
    expect(
      decidirNumeroDeEnvio({ elegiveis: [a, b], funilDoNegocio: SERVICO, numerosDoDono: ["b"], numerosDasConversas: ["a"] }),
    ).toEqual({ tipo: "numero", canalId: "b", regra: "dono_do_negocio" });
  });

  it("sem negócio: o número da conversa mais recente do contato", () => {
    expect(
      decidirNumeroDeEnvio({
        elegiveis: [comercial, operacional],
        funilDoNegocio: null,
        numerosDoDono: [],
        numerosDasConversas: [operacional.id, comercial.id],
      }),
    ).toEqual({ tipo: "numero", canalId: operacional.id, regra: "ultima_conversa" });
  });

  it("a última conversa só conta entre os que sobraram dos degraus anteriores", () => {
    const a = { id: "a", entry_pipeline_id: SERVICO };
    const b = { id: "b", entry_pipeline_id: SERVICO };
    const c = { id: "c", entry_pipeline_id: VENDAS };
    expect(
      decidirNumeroDeEnvio({ elegiveis: [a, b, c], funilDoNegocio: SERVICO, numerosDoDono: [], numerosDasConversas: ["c", "b"] }),
    ).toEqual({ tipo: "numero", canalId: "b", regra: "ultima_conversa" });
  });

  it("um número só: é ele", () => {
    expect(
      decidirNumeroDeEnvio({ elegiveis: [operacional], funilDoNegocio: null, numerosDoDono: [], numerosDasConversas: [] }),
    ).toEqual({ tipo: "numero", canalId: operacional.id, regra: "unico_numero" });
  });

  it("vários e nenhuma regra decide: o operador escolhe", () => {
    expect(
      decidirNumeroDeEnvio({ elegiveis: [comercial, operacional], funilDoNegocio: null, numerosDoDono: [], numerosDasConversas: [] }),
    ).toEqual({ tipo: "escolher", opcoes: [comercial.id, operacional.id] });
  });

  it("a escolha do operador vence — se o número ainda pode enviar", () => {
    const base = { elegiveis: [comercial, operacional], funilDoNegocio: VENDAS, numerosDoDono: [], numerosDasConversas: [] };
    expect(decidirNumeroDeEnvio({ ...base, escolhido: operacional.id })).toEqual({
      tipo: "numero",
      canalId: operacional.id,
      regra: "escolhido",
    });
    // Número que não está entre os elegíveis (excluído, caído) é ignorado.
    expect(decidirNumeroDeEnvio({ ...base, escolhido: "num-excluido" })).toEqual({
      tipo: "numero",
      canalId: comercial.id,
      regra: "funil_do_negocio",
    });
  });

  it("sem número vivo: sem_numero", () => {
    expect(
      decidirNumeroDeEnvio({ elegiveis: [], funilDoNegocio: VENDAS, numerosDoDono: [], numerosDasConversas: [] }),
    ).toEqual({ tipo: "sem_numero" });
  });
});

// ─── Leitor, com banco falso que aplica os filtros ───────────────────────────

type Linha = Record<string, unknown>;

function bancoFalso(tabelas: Record<string, Linha[]>) {
  const from = (nome: string) => {
    const filtros: Array<(l: Linha) => boolean> = [];
    let ordem: string | null = null;
    let limite: number | null = null;
    const linhas = () => {
      let r = (tabelas[nome] ?? []).filter((l) => filtros.every((f) => f(l)));
      if (ordem) {
        const c = ordem;
        r = [...r].sort((a, b) => String(b[c] ?? "").localeCompare(String(a[c] ?? "")));
      }
      return limite === null ? r : r.slice(0, limite);
    };
    const b: Record<string, unknown> = {};
    b.select = () => b;
    b.eq = (c: string, v: unknown) => (filtros.push((l) => l[c] === v), b);
    b.is = (c: string, v: unknown) => (filtros.push((l) => (l[c] ?? null) === v), b);
    b.not = (c: string) => (filtros.push((l) => (l[c] ?? null) !== null), b);
    b.in = (c: string, vs: unknown[]) => (filtros.push((l) => vs.includes(l[c])), b);
    b.order = (c: string) => ((ordem ??= c), b);
    b.limit = (n: number) => ((limite = n), b);
    b.maybeSingle = async () => {
      const l = linhas()[0] ?? null;
      if (l && nome === "conversations") {
        const sessao = (tabelas.channel_sessions ?? []).find((s) => s.id === l.channel_session_id) ?? null;
        return { data: { ...l, channel_sessions: sessao }, error: null };
      }
      return { data: l, error: null };
    };
    b.then = (ok: (v: unknown) => unknown, erro: (e: unknown) => unknown) =>
      Promise.resolve({ data: linhas(), error: null }).then(ok, erro);
    return b;
  };
  return { from } as never;
}

const ORG = "org-1";
const CONTATO = "contato-1";

function cenario(extra: Partial<Record<string, Linha[]>> = {}) {
  return {
    channel_sessions: [
      // O número excluído do histórico: WAHA parado, sem telefone, arquivado.
      { id: "num-historico", organization_id: ORG, display_name: "Histórico importado", phone_number: null, provider: "waha", status: "STOPPED", archived_at: "2026-12-01T00:00:00Z" },
      { id: "num-comercial", organization_id: ORG, display_name: "Comercial", phone_number: "+5511900000001", provider: "meta_cloud", status: "WORKING", archived_at: null, entry_pipeline_id: VENDAS },
      { id: "num-operacional", organization_id: ORG, display_name: "Operacional", phone_number: "+5511900000002", provider: "waha", status: "WORKING", archived_at: null, entry_pipeline_id: null },
      // Outra organização: nunca aparece.
      { id: "num-alheio", organization_id: "org-2", display_name: "Alheio", phone_number: "+5511900000003", provider: "waha", status: "WORKING", archived_at: null },
    ],
    conversations: [
      { id: "conv-historico", organization_id: ORG, contact_id: CONTATO, is_group: false, channel_session_id: "num-historico", last_message_at: "2026-12-10" },
    ],
    crm_leads: [],
    channel_routing_responsibles: [],
    channel_routing_policies: [],
    ...extra,
  };
}

describe("conversaEmNumeroExcluido — a pergunta barata do envio", () => {
  it("responde pelo arquivamento do número da conversa", async () => {
    const db = bancoFalso(
      cenario({
        conversations: [
          ...cenario().conversations,
          { id: "conv-viva", organization_id: ORG, contact_id: CONTATO, is_group: false, channel_session_id: "num-comercial" },
        ],
      }),
    );
    expect(await conversaEmNumeroExcluido(db, ORG, "conv-historico")).toBe(true);
    expect(await conversaEmNumeroExcluido(db, ORG, "conv-viva")).toBe(false);
    expect(await conversaEmNumeroExcluido(db, "org-2", "conv-historico")).toBe(false);
  });
});

describe("numeroDaConversaExcluida — o leitor", () => {
  it("conversa de número vivo: arquivada false", async () => {
    const db = bancoFalso(
      cenario({
        conversations: [{ id: "conv-viva", organization_id: ORG, contact_id: CONTATO, is_group: false, channel_session_id: "num-comercial" }],
      }),
    );
    expect(await numeroDaConversaExcluida(db, ORG, "conv-viva")).toEqual({ arquivada: false });
  });

  it("conversa de outra organização não é achada", async () => {
    expect(await numeroDaConversaExcluida(bancoFalso(cenario()), "org-2", "conv-historico")).toBeNull();
  });

  it("negócio aberto num funil de serviço: vai pelo número que não é dedicado a vendas, e o excluído nunca é opção", async () => {
    const db = bancoFalso(
      cenario({
        crm_leads: [
          { organization_id: ORG, contact_id: CONTATO, status: "open", pipeline_id: SERVICO, owner_user_id: null, last_activity_at: "2026-12-14" },
          { organization_id: ORG, contact_id: CONTATO, status: "won", pipeline_id: VENDAS, owner_user_id: null, last_activity_at: "2026-12-15" },
        ],
      }),
    );
    const r = await numeroDaConversaExcluida(db, ORG, "conv-historico");
    expect(r && r.arquivada && r.decisao).toEqual({ tipo: "numero", canalId: "num-operacional", regra: "funil_do_negocio" });
    expect(r && r.arquivada && r.destino).toMatchObject({ id: "num-operacional", conversation_id: null });
    expect(r && r.arquivada && r.opcoes.map((o) => o.id).sort()).toEqual(["num-comercial", "num-operacional"]);
    expect(JSON.stringify(r)).not.toContain("meta_cloud");
  });

  it("negócio no funil de vendas: o número de vendas, e a conversa que já existe nele", async () => {
    const db = bancoFalso(
      cenario({
        crm_leads: [{ organization_id: ORG, contact_id: CONTATO, status: "open", pipeline_id: VENDAS, owner_user_id: null }],
        conversations: [
          ...cenario().conversations,
          { id: "conv-comercial", organization_id: ORG, contact_id: CONTATO, is_group: false, channel_session_id: "num-comercial", last_message_at: "2026-12-01" },
        ],
      }),
    );
    const r = await numeroDaConversaExcluida(db, ORG, "conv-historico");
    expect(r && r.arquivada && r.destino).toMatchObject({ id: "num-comercial", conversation_id: "conv-comercial", regra: "funil_do_negocio" });
  });

  it("o dono do negócio é responsável por um número: é ele", async () => {
    const db = bancoFalso(
      cenario({
        channel_sessions: cenario().channel_sessions.map((s) => ({ ...s, entry_pipeline_id: null })),
        crm_leads: [{ organization_id: ORG, contact_id: CONTATO, status: "open", pipeline_id: SERVICO, owner_user_id: "u-oper" }],
        channel_routing_responsibles: [{ organization_id: ORG, user_id: "u-oper", policy_id: "pol-1" }],
        channel_routing_policies: [{ id: "pol-1", organization_id: ORG, channel_session_id: "num-operacional" }],
      }),
    );
    const r = await numeroDaConversaExcluida(db, ORG, "conv-historico");
    expect(r && r.arquivada && r.decisao).toEqual({ tipo: "numero", canalId: "num-operacional", regra: "dono_do_negocio" });
  });

  it("sem negócio e sem outra conversa, com dois números: escolher", async () => {
    const r = await numeroDaConversaExcluida(bancoFalso(cenario()), ORG, "conv-historico");
    expect(r && r.arquivada && r.decisao.tipo).toBe("escolher");
    expect(r && r.arquivada && r.destino).toBeNull();
  });
});

describe("trocaPelaDeNumeroVivo — o atalho 'Abrir conversa'", () => {
  const excluidos = new Set(["num-historico"]);
  it("a mais recente de número vivo fica", () => {
    expect(trocaPelaDeNumeroVivo({ channel_session_id: "num-comercial" }, { channel_session_id: "num-operacional" }, excluidos)).toBe(false);
  });
  it("a de número excluído cede para a de número vivo, mesmo mais antiga", () => {
    expect(trocaPelaDeNumeroVivo({ channel_session_id: "num-historico" }, { channel_session_id: "num-comercial" }, excluidos)).toBe(true);
  });
  it("só histórico: fica a mais recente do histórico", () => {
    expect(trocaPelaDeNumeroVivo(undefined, { channel_session_id: "num-historico" }, excluidos)).toBe(true);
    expect(trocaPelaDeNumeroVivo({ channel_session_id: "num-historico" }, { channel_session_id: "num-historico" }, excluidos)).toBe(false);
  });
});

describe("numeroDaConversaForaDaLista — quando a tela pergunta", () => {
  it("lista que não chegou não é exclusão", () => {
    expect(numeroDaConversaForaDaLista(undefined, "x")).toBe(false);
  });
  it("número fora da lista de vivos: pergunta", () => {
    expect(numeroDaConversaForaDaLista([{ id: "a" }], "x")).toBe(true);
    expect(numeroDaConversaForaDaLista([{ id: "x" }], "x")).toBe(false);
  });
});
