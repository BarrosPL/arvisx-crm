import { beforeEach, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
import { resolveAuthDual, tetoDeEscritaDoToken } from "@/lib/api/auth-dual";
import { GET } from "./route";

vi.mock("@/lib/api/auth-dual", () => ({
  resolveAuthDual: vi.fn(),
  tetoDeEscritaDoToken: vi.fn(),
}));

const ORG = "11111111-1111-4111-8111-111111111111";
const voz = { channel: "voice", organization_id: ORG, published_version_id: null, archived_at: null };

type Linha = Record<string, unknown>;

/** Consulta falsa que aplica `.eq` e `.is` como o PostgREST. */
function consultaFalsa(agentes: Linha[]) {
  let atuais = agentes;
  const consulta = {
    select: () => consulta,
    eq(coluna: string, valor: unknown) {
      atuais = atuais.filter((a) => a[coluna] === valor);
      return consulta;
    },
    is(coluna: "archived_at" | "paused_at", valor: null) {
      atuais = atuais.filter((a) => (a[coluna] ?? null) === valor);
      return consulta;
    },
    neq(coluna: "channel", valor: string) {
      atuais = atuais.filter((a) => a[coluna] !== valor);
      return consulta;
    },
    order(coluna: string) {
      return coluna === "created_at" ? Promise.resolve({ data: atuais, error: null }) : consulta;
    },
  };
  return consulta;
}

function preparar(agentes: Linha[]) {
  vi.mocked(resolveAuthDual).mockResolvedValue({
    ok: true,
    organizationId: ORG,
    supabase: { from: () => consultaFalsa(agentes) },
  } as unknown as Awaited<ReturnType<typeof resolveAuthDual>>);
  vi.mocked(tetoDeEscritaDoToken).mockResolvedValue(null);
}

beforeEach(() => {
  vi.clearAllMocks();
});

it("oferece na Telefonia apenas os agentes de voz ativos, mesmo sem versão", async () => {
  preparar([
    { ...voz, id: "ativo", name: "Recepção", is_active: true, paused_at: null },
    { ...voz, id: "inativo", name: "Em configuração", is_active: false, paused_at: null },
    {
      ...voz,
      id: "vizinho",
      name: "Outra empresa",
      organization_id: "vizinha",
      is_active: true,
      paused_at: null,
    },
    { ...voz, id: "arquivado", name: "Antigo", archived_at: "2026-01-01", is_active: true, paused_at: null },
    {
      ...voz,
      id: "mensagens",
      name: "Mensagens",
      channel: "whatsapp",
      is_active: true,
      paused_at: null,
    },
  ]);

  const res = await GET(new NextRequest("http://localhost/api/v1/ai/agents/assignable?channel=voice"));

  expect(res.status).toBe(200);
  expect(await res.json()).toEqual({
    data: [{ agent_id: "ativo", name: "Recepção", version_number: null }],
  });
});

it("nunca oferece o agente de comentários como destino, mesmo publicado e sem filtro de canal", async () => {
  const org = "11111111-1111-4111-8111-111111111111";
  const base = { organization_id: org, archived_at: null, paused_at: null, is_active: true, kind: "mcp_agent" };
  let agentes = [
    { ...base, id: "atendimento", name: "Atendimento", channel: "whatsapp", published_version_id: "v1" },
    { ...base, id: "comentarios", name: "Comentários", channel: "comments", published_version_id: "v2" },
  ];
  const consulta = {
    select: () => consulta,
    eq(coluna: "channel" | "organization_id", valor: string) {
      agentes = agentes.filter((a) => a[coluna] === valor);
      return consulta;
    },
    is(coluna: "archived_at", valor: null) {
      agentes = agentes.filter((a) => a[coluna] === valor);
      return consulta;
    },
    neq(coluna: "channel", valor: string) {
      agentes = agentes.filter((a) => a[coluna] !== valor);
      return consulta;
    },
    order(coluna: string) {
      return coluna === "created_at" ? Promise.resolve({ data: agentes, error: null }) : consulta;
    },
  };
  const versoes = {
    select: () => versoes,
    eq: () => versoes,
    in: () => Promise.resolve({ data: [{ id: "v1", version_number: 3 }, { id: "v2", version_number: 1 }], error: null }),
  };
  vi.mocked(resolveAuthDual).mockResolvedValue({
    ok: true,
    organizationId: org,
    supabase: { from: (t: string) => (t === "ai_agents" ? consulta : versoes) },
  } as unknown as Awaited<ReturnType<typeof resolveAuthDual>>);
  vi.mocked(tetoDeEscritaDoToken).mockResolvedValue(null);

  const res = await GET(new NextRequest("http://localhost/api/v1/ai/agents/assignable"));

  expect(res.status).toBe(200);
  const corpo = (await res.json()) as { data: Array<{ agent_id: string }> };
  expect(corpo.data.map((a) => a.agent_id)).toEqual(["atendimento"]);
});

it("não oferece na Telefonia o agente de voz pausado, mas mantém o ativo e não pausado", async () => {
  preparar([
    { ...voz, id: "ligado", name: "Atendimento", is_active: true, paused_at: null },
    {
      ...voz,
      id: "pausado",
      name: "Pausado",
      is_active: true,
      paused_at: "2026-12-01T12:00:00.000Z",
    },
    { ...voz, id: "inativo", name: "Desligado", is_active: false, paused_at: null },
    { ...voz, id: "arquivado", name: "Arquivado", archived_at: "2026-01-01", is_active: true, paused_at: null },
  ]);

  const res = await GET(new NextRequest("http://localhost/api/v1/ai/agents/assignable?channel=voice"));

  expect(res.status).toBe(200);
  expect(await res.json()).toEqual({
    data: [{ agent_id: "ligado", name: "Atendimento", version_number: null }],
  });
});
