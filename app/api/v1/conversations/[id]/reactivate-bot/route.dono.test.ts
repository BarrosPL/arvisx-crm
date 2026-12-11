/**
 * "Devolver ao automático" — QUALQUER PESSOA DA EQUIPE DEVOLVE (11/12/2026).
 *
 * A #3436 recusava (403) o `agent` que tentava devolver conversa assumida por
 * OUTRO atendente; só `manager`+ podia. Decisão do dono do CRM, para todas as
 * empresas: qualquer membro da equipe com papel `agent` ou acima devolve, mesmo
 * conversa de colega. O que continua barrando:
 *   - papel abaixo de `agent` (viewer): a rota exige `requireRole("agent")`;
 *   - conversa de outra empresa: a leitura é escopada pela org da sessão → 404;
 *   - corrida: o dono lido vai como `expectedAssignee` (409 se mudou);
 *   - contato "sempre humano": recusa dentro de `devolverAtendimentoAoAgente`.
 *
 * ─── SABOTAGEM ─────────────────────────────────────────────────────────────
 * - Reintroduzir o ramo `if (dono && dono !== eu && !roleAtLeast(..., "manager"))`
 *   na rota: o caso "agent devolve conversa assumida por COLEGA" acusa (403 em
 *   vez de 200).
 * - Trocar `requireRole("agent")` por `requireRole("viewer")`: o caso do viewer
 *   acusa (o dublê de `requireRole` aplica o mínimo pedido).
 * - Deixar de passar `expectedAssignee: dono`: o caso do colega acusa (a
 *   proteção de corrida tem de continuar valendo para quem não é o dono).
 * - Tirar `.eq("organization_id", …)` da leitura do dono: o caso de outra
 *   empresa acusa.
 *
 * O que este arquivo mede: a REGRA da rota (`devolverAtendimentoAoAgente` é
 * mockada). O isolamento por organização, com a função de verdade e dois
 * tenants semeados, está em `route.isolamento.test.ts`.
 */
import { NextResponse, NextRequest } from "next/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { requireRole } from "@/lib/auth/require-role";
import { ROLE_RANK, type Role } from "@/lib/auth/types";
import { devolverAtendimentoAoAgente } from "@/lib/escalacao/retomada";
import { requireSupportWrite } from "@/lib/impersonate/support";
import { createClient } from "@/lib/supabase/server";

import { POST } from "./route";

vi.mock("@/lib/impersonate/support", () => ({ requireSupportWrite: vi.fn() }));
vi.mock("@/lib/auth/require-role", () => ({ requireRole: vi.fn() }));
vi.mock("@/lib/supabase/server", () => ({ createClient: vi.fn() }));
vi.mock("@/lib/escalacao/retomada", () => ({ devolverAtendimentoAoAgente: vi.fn() }));

const ORG = "11111111-1111-4111-8111-111111111111";
const EU = "22222222-2222-4222-8222-222222222222";
const COLEGA = "33333333-3333-4333-8333-333333333333";
const CONVERSA = "44444444-4444-4444-8444-444444444444";

/**
 * Sessão com o papel dado. O dublê de `requireRole` segue o contrato da função
 * real: papel abaixo do mínimo pedido → `{ ok: false, response: 403 }`.
 */
function sessao(role: Role, idioma = "pt-BR") {
  vi.mocked(requireRole).mockImplementation(async (min: Role) => {
    if (ROLE_RANK[role] < ROLE_RANK[min]) {
      return {
        ok: false,
        response: NextResponse.json(
          { error: { code: "forbidden_role", message: "Sem permissão." } },
          { status: 403 },
        ),
      } as Awaited<ReturnType<typeof requireRole>>;
    }
    return {
      ok: true,
      user: { id: EU, idioma },
      org: { orgId: ORG, role },
    } as Awaited<ReturnType<typeof requireRole>>;
  });
}

/**
 * A conversa pertence a `dono` (ou a ninguém, com `null`). O dublê aplica o
 * filtro de organização de verdade: a conversa mora em `orgDaConversa`, e se a
 * leitura não filtrar por essa org (ou filtrar por outra) ela não é achada.
 */
function conversaDe(dono: string | null, orgDaConversa = ORG) {
  const filtros = new Map<string, unknown>();
  const b: Record<string, unknown> = {};
  b.select = () => b;
  b.eq = (coluna: string, valor: unknown) => {
    filtros.set(coluna, valor);
    return b;
  };
  b.maybeSingle = async () => ({
    data:
      filtros.get("id") === CONVERSA && filtros.get("organization_id") === orgDaConversa
        ? { id: CONVERSA, assigned_to_user_id: dono }
        : null,
    error: null,
  });
  vi.mocked(createClient).mockResolvedValue({ from: () => b } as never);
}

const chamar = () =>
  POST(new NextRequest(`http://localhost/api/v1/conversations/${CONVERSA}/reactivate-bot`, { method: "POST" }), {
    params: Promise.resolve({ id: CONVERSA }),
  });

beforeEach(() => {
  vi.clearAllMocks();
  vi.mocked(requireSupportWrite).mockResolvedValue(null);
  vi.mocked(devolverAtendimentoAoAgente).mockResolvedValue({
    ok: true,
    conversationId: CONVERSA,
    jaEstavaComOAgente: false,
    continuidade: {
      houveAtendimentoHumano: true,
      resumo: "",
      decisoes: [],
      notas: [],
      chamados: [],
      pendenciaComOCliente: null,
    },
  } as Awaited<ReturnType<typeof devolverAtendimentoAoAgente>>);
});

describe("reactivate-bot — qualquer pessoa da equipe devolve", () => {
  it("agent devolve conversa assumida por COLEGA (200), com o dono lido como precondição", async () => {
    sessao("agent");
    conversaDe(COLEGA);
    const res = await chamar();
    const corpo = await res.json();

    expect(res.status).toBe(200);
    expect(corpo.data.reactivated).toBe(true);
    expect(vi.mocked(requireRole).mock.calls[0]![0]).toBe("agent");
    expect(devolverAtendimentoAoAgente).toHaveBeenCalledTimes(1);
    const [deps, input] = vi.mocked(devolverAtendimentoAoAgente).mock.calls[0]!;
    // A proteção de corrida continua: se o dono mudar entre a leitura e a
    // escrita, a função recusa com `assignment_conflict`.
    expect(input).toEqual({ conversationId: CONVERSA, expectedAssignee: COLEGA, limparClassificacaoDaIa: true });
    expect(deps.organizationId).toBe(ORG);
    expect(deps.actor).toEqual({ type: "user", id: EU, role: "agent" });
  });

  it("viewer NÃO devolve: 403 do papel e nada é lido nem devolvido", async () => {
    sessao("viewer");
    conversaDe(COLEGA);
    const res = await chamar();
    const corpo = await res.json();

    expect(res.status).toBe(403);
    expect(corpo.error.code).toBe("forbidden_role");
    expect(createClient).not.toHaveBeenCalled();
    expect(devolverAtendimentoAoAgente).not.toHaveBeenCalled();
  });

  it("conversa de OUTRA empresa: 404 e nada é devolvido (a leitura filtra pela org da sessão)", async () => {
    sessao("agent");
    conversaDe(COLEGA, "99999999-9999-4999-8999-999999999999");
    const res = await chamar();
    const corpo = await res.json();

    expect(res.status).toBe(404);
    expect(corpo.error.code).toBe("not_found");
    expect(devolverAtendimentoAoAgente).not.toHaveBeenCalled();
  });

  it("corrida: alguém assumiu entre a leitura e a devolução → 409, sem sucesso falso", async () => {
    sessao("agent");
    conversaDe(COLEGA);
    vi.mocked(devolverAtendimentoAoAgente).mockResolvedValue({ ok: false, erro: "assignment_conflict" } as never);
    const res = await chamar();

    expect(res.status).toBe(409);
  });

  it("contato 'sempre humano' continua recusando (409), mesmo para quem pode devolver", async () => {
    sessao("agent");
    conversaDe(COLEGA);
    vi.mocked(devolverAtendimentoAoAgente).mockResolvedValue({ ok: false, erro: "contato_sempre_humano" } as never);
    const res = await chamar();
    const corpo = await res.json();

    expect(res.status).toBe(409);
    expect(corpo.error.message).toContain("sempre atendimento humano");
  });

  it("CONTROLE: agent na conversa sem dono devolve (200)", async () => {
    sessao("agent");
    conversaDe(null);
    const res = await chamar();

    expect(res.status).toBe(200);
    expect(vi.mocked(devolverAtendimentoAoAgente).mock.calls[0]![1]).toEqual({
      conversationId: CONVERSA,
      expectedAssignee: null,
      limparClassificacaoDaIa: true,
    });
  });

  it("CONTROLE: agent na PRÓPRIA conversa devolve (200)", async () => {
    sessao("agent");
    conversaDe(EU);
    const res = await chamar();

    expect(res.status).toBe(200);
    expect(devolverAtendimentoAoAgente).toHaveBeenCalledTimes(1);
  });

  it("CONTROLE: manager na conversa do colega devolve (200)", async () => {
    sessao("manager");
    conversaDe(COLEGA);
    const res = await chamar();

    expect(res.status).toBe(200);
    expect(devolverAtendimentoAoAgente).toHaveBeenCalledTimes(1);
  });
});
