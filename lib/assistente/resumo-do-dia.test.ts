/**
 * Resumo do dia: os números por papel batem com as linhas do banco, sem vazar
 * outra organização, e o foco é a coisa mais urgente daquele papel.
 */
import { describe, expect, it, vi } from "vitest";

vi.mock("@/lib/routing/queue", () => ({
  getQueueStatus: async () => ({ queue_size: 0, avg_wait_seconds: 0, online_eligible_count: 2 }),
}));

import { lerResumoDoDia, papelDoResumo } from "./resumo-do-dia";

type Linha = Record<string, unknown>;
const AGORA = new Date("2026-12-07T13:00:00Z"); // 10h em São Paulo
const ORG = "org-1";
const EU = "user-1";
const dias = (n: number) => new Date(AGORA.getTime() - n * 86_400_000).toISOString();
const min = (n: number) => new Date(AGORA.getTime() - n * 60_000).toISOString();

/** Um PostgREST de bolso: aplica os filtros que o módulo usa sobre linhas em memória. */
function banco(tabelas: Record<string, Linha[]>) {
  return {
    from(tabela: string) {
      let linhas = [...(tabelas[tabela] ?? [])];
      let limite = Infinity;
      let contar = false;
      let soCabeca = false;
      const q = {
        select(_c: string, o?: { count?: string; head?: boolean }) {
          contar = Boolean(o?.count);
          soCabeca = Boolean(o?.head);
          return q;
        },
        eq: (c: string, v: unknown) => ((linhas = linhas.filter((l) => l[c] === v)), q),
        is: (c: string, v: unknown) => ((linhas = linhas.filter((l) => (l[c] ?? null) === v)), q),
        in: (c: string, vs: unknown[]) => ((linhas = linhas.filter((l) => vs.includes(l[c]))), q),
        lt: (c: string, v: string) => ((linhas = linhas.filter((l) => l[c] != null && String(l[c]) < v)), q),
        gte: (c: string, v: string) => ((linhas = linhas.filter((l) => l[c] != null && String(l[c]) >= v)), q),
        order: (c: string, o?: { ascending?: boolean }) => {
          linhas.sort((a, b) => {
            const x = a[c] as string | null, y = b[c] as string | null;
            if (x === y) return 0;
            if (x == null) return 1;
            if (y == null) return -1;
            return (x < y ? -1 : 1) * (o?.ascending === false ? -1 : 1);
          });
          return q;
        },
        limit: (n: number) => ((limite = n), q),
        maybeSingle: async () => ({ data: linhas[0] ?? null, error: null }),
        then(ok: (r: { data: Linha[] | null; count: number | null; error: null }) => unknown) {
          return Promise.resolve({
            data: soCabeca ? null : linhas.slice(0, limite),
            count: contar ? linhas.length : null,
            error: null,
          }).then(ok);
        },
      };
      return q;
    },
  } as never;
}

const base = () => ({
  organizations: [{ id: ORG, timezone: "America/Sao_Paulo" }],
  ai_agents: [{ organization_id: ORG, kind: "atendente", is_active: true, paused_at: null, published_version_id: "v1", archived_at: null }],
  conversations: [
    { id: "c1", organization_id: ORG, comando_da_conversa: "aguardando", awaiting_since: min(42), is_group: false, assigned_to_user_id: null, contacts: { display_name: "Diego Alves" } },
    { id: "c2", organization_id: ORG, comando_da_conversa: "aguardando", awaiting_since: min(5), is_group: false, assigned_to_user_id: null, contacts: { name: "Bia" } },
    { id: "c3", organization_id: ORG, comando_da_conversa: "humano", awaiting_since: min(18), is_group: false, assigned_to_user_id: EU, contacts: { display_name: "Ana Paula" } },
    { id: "c4", organization_id: ORG, comando_da_conversa: "humano", awaiting_since: null, is_group: false, assigned_to_user_id: EU, contacts: null },
    { id: "x1", organization_id: "outra", comando_da_conversa: "aguardando", awaiting_since: min(500), is_group: false, assigned_to_user_id: null, contacts: null },
  ],
  crm_leads: [
    { id: "l1", organization_id: ORG, status: "open", title: "Carla Souza", value_cents: 89000, currency: "BRL", stage_changed_at: dias(9), owner_user_id: EU, crm_stages: { name: "Proposta" } },
    { id: "l2", organization_id: ORG, status: "open", title: "Pedro", value_cents: 20000, currency: "BRL", stage_changed_at: dias(12), owner_user_id: "outro", crm_stages: { name: "Contato" } },
    { id: "l3", organization_id: ORG, status: "open", title: "Novo", value_cents: 99999, currency: "BRL", stage_changed_at: dias(1), owner_user_id: EU, crm_stages: { name: "Contato" } },
    { id: "w1", organization_id: ORG, status: "won", value_cents: 120000, currency: "BRL", closed_at: dias(2) },
    { id: "w2", organization_id: ORG, status: "won", value_cents: 100000, currency: "BRL", closed_at: dias(10) },
    { id: "x2", organization_id: "outra", status: "open", title: "Vaza", value_cents: 9_999_999, currency: "BRL", stage_changed_at: dias(30) },
  ],
  crm_tasks: [
    { id: "t1", organization_id: ORG, status: "pending", title: "Ligar para a Carla", due_date: dias(1), assigned_to: EU },
    { id: "t2", organization_id: ORG, status: "pending", title: "Hoje à tarde", due_date: "2026-12-07T18:00:00Z", assigned_to: EU },
    { id: "t3", organization_id: ORG, status: "done", title: "Feita", due_date: dias(1), assigned_to: EU },
    { id: "t4", organization_id: ORG, status: "pending", title: "Amanhã", due_date: "2026-12-08T15:00:00Z", assigned_to: EU },
  ],
});

const numero = (r: Awaited<ReturnType<typeof lerResumoDoDia>>, chave: string) => r.numeros.find((n) => n.chave === chave);

describe("papel", () => {
  it("admin é dono, manager é gerente, o resto é atendente", () => {
    expect([papelDoResumo("admin"), papelDoResumo("manager"), papelDoResumo("agent"), papelDoResumo("viewer")]).toEqual([
      "dono",
      "gerente",
      "atendente",
      "atendente",
    ]);
  });
});

describe("dono", () => {
  it("fila, parados com o valor em jogo, fechado na semana contra a passada e tarefas atrasadas; foco no parado mais valioso", async () => {
    const r = await lerResumoDoDia(banco(base()), { orgId: ORG, userId: EU, role: "admin", agora: AGORA });
    expect(r.dia).toBe("2026-12-07");
    expect(numero(r, "fila")).toMatchObject({ valor: 2, apoio: { tipo: "minutos", valor: 42 }, alerta: true });
    expect(numero(r, "parados")).toMatchObject({ valor: 2, apoio: { tipo: "centavos", valor: 109000 } });
    expect(numero(r, "fechado_semana")).toMatchObject({ valor: 120000, apoio: { tipo: "percentual", valor: 20 } });
    expect(numero(r, "tarefas_atrasadas")).toMatchObject({ valor: 1 });
    expect(r.foco).toMatchObject({ tipo: "negocio_parado", titulo: "Carla Souza", etapa: "Proposta", dias: 9, href: "/app/leads/l1" });
  });
});

describe("gerente", () => {
  it("foco na conversa há mais tempo sem dono, com o link que abre ela na Fila", async () => {
    const r = await lerResumoDoDia(banco(base()), { orgId: ORG, userId: EU, role: "manager", agora: AGORA });
    expect(numero(r, "atendentes_online")).toMatchObject({ valor: 2, alerta: false });
    expect(r.foco).toEqual({ tipo: "conversa_sem_dono", nome: "Diego Alves", minutos: 42, href: "/app/inbox?filter=unassigned&id=c1" });
  });
});

describe("atendente", () => {
  it("minhas conversas (quantas esperando), tarefas até o fim do dia local e meus parados; foco em quem espera há mais tempo", async () => {
    const r = await lerResumoDoDia(banco(base()), { orgId: ORG, userId: EU, role: "agent", agora: AGORA });
    expect(numero(r, "minhas_conversas")).toMatchObject({ valor: 2, apoio: { valor: 1 }, href: "/app/inbox?filter=mine" });
    expect(numero(r, "tarefas_hoje")).toMatchObject({ valor: 2, apoio: { valor: 1 }, alerta: true });
    expect(numero(r, "meus_parados")).toMatchObject({ valor: 1 });
    expect(r.foco).toEqual({ tipo: "conversa_esperando", nome: "Ana Paula", minutos: 18, href: "/app/inbox?filter=mine&id=c3" });
  });

  it("dia tranquilo: zeros, sem alerta e sem foco inventado", async () => {
    const r = await lerResumoDoDia(
      banco({ organizations: [{ id: ORG, timezone: "America/Sao_Paulo" }] }),
      { orgId: ORG, userId: EU, role: "agent", agora: AGORA },
    );
    expect(r.numeros.every((n) => n.valor === 0 && !n.alerta)).toBe(true);
    expect(r.foco).toBeNull();
  });
});
